import assert from "node:assert/strict";
import test, { after } from "node:test";

import {
  cleanupTestUsers,
  registerTestUser,
  type TestUser,
} from "../helpers/api";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

import {
  adminAdjustCredits,
  beginAiCharge,
  getCommercialAccount,
  releaseExpiredReservations,
  withAiCharge,
} from "@/lib/server/commercial";
import { getAiOutputLimit } from "@/lib/server/ai-limits";
import { query } from "@/lib/server/db";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

async function newUser(suffix: string) {
  const user = await registerTestUser(suffix, "seeker");
  users.push(user);
  return user;
}

test("套餐与点数：月度体验额度、成功扣一次、失败释放、流水守恒", async () => {
  const user = await newUser("commerce-basic");
  const account = await getCommercialAccount(user.id, user.role);
  assert.equal(account.plan.code, "beta_trial");
  assert.equal(account.balance, 40);
  assert.equal(account.featurePrices.length, 10);
  assert.ok(account.featurePrices.some((item) => item.points === 1));

  let requestId = "";
  await withAiCharge(
    {
      userId: user.id,
      role: "seeker",
      feature: "interview_answer",
      idempotencyKey: `basic-success-${Date.now()}`,
    },
    async (id) => {
      requestId = id;
      assert.equal(getAiOutputLimit(), 2800);
      return "ok";
    },
  );
  assert.ok(requestId);
  assert.equal((await getCommercialAccount(user.id, user.role)).balance, 39);

  await assert.rejects(
    withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "resume_optimization",
        idempotencyKey: `basic-fail-${Date.now()}`,
      },
      async () => {
        throw new Error("simulated upstream failure");
      },
    ),
    /simulated upstream failure/,
  );
  assert.equal((await getCommercialAccount(user.id, user.role)).balance, 39);

  const reservations = await query<{
    request_id: string;
    status: string;
    points: number;
  }>(
    `SELECT request_id, status, points
     FROM ai_quota_reservations
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [user.id],
  );
  assert.equal(reservations.rows.length, 2);
  assert.equal(
    reservations.rows.find((row) => row.request_id === requestId)?.status,
    "settled",
  );
  assert.equal(
    reservations.rows.find((row) => row.request_id !== requestId)?.status,
    "released",
  );
  const net = await query<{ net: string | number }>(
    `SELECT COALESCE(sum(points_delta), 0)::bigint AS net
     FROM ai_credit_transactions WHERE user_id = $1`,
    [user.id],
  );
  const remaining = await query<{ remaining: string | number }>(
    `SELECT COALESCE(sum(points_remaining), 0)::bigint AS remaining
     FROM ai_credit_lots WHERE user_id = $1`,
    [user.id],
  );
  assert.equal(Number(net.rows[0]?.net), Number(remaining.rows[0]?.remaining));
});

test("幂等与并发：同一键只执行一次，余额不足时绝不超扣", async () => {
  const sameKeyUser = await newUser("commerce-idem");
  await getCommercialAccount(sameKeyUser.id, sameKeyUser.role);
  const sameKey = `same-${Date.now()}`;
  let operations = 0;
  const sameKeyResults = await Promise.allSettled(
    Array.from({ length: 5 }, () =>
      withAiCharge(
        {
          userId: sameKeyUser.id,
          role: "seeker",
          feature: "interview_answer",
          idempotencyKey: sameKey,
        },
        async () => {
          operations += 1;
          await new Promise((resolve) => setTimeout(resolve, 80));
          return "done";
        },
      ),
    ),
  );
  assert.equal(
    sameKeyResults.filter((item) => item.status === "fulfilled").length,
    1,
  );
  assert.equal(operations, 1);
  assert.equal(
    (await getCommercialAccount(sameKeyUser.id, sameKeyUser.role)).balance,
    39,
  );

  const lowUser = await newUser("commerce-low");
  await getCommercialAccount(lowUser.id, lowUser.role);
  await adminAdjustCredits({
    userId: lowUser.id,
    points: -39,
    reason: "并发测试调整余额",
    actorId: lowUser.id,
  });
  assert.equal((await getCommercialAccount(lowUser.id, lowUser.role)).balance, 1);
  let lowOperations = 0;
  const lowResults = await Promise.allSettled(
    Array.from({ length: 6 }, (_, index) =>
      withAiCharge(
        {
          userId: lowUser.id,
          role: "seeker",
          feature: "interview_answer",
          idempotencyKey: `low-${index}-${Date.now()}`,
        },
        async () => {
          lowOperations += 1;
          await new Promise((resolve) => setTimeout(resolve, 80));
          return "done";
        },
      ),
    ),
  );
  assert.equal(lowResults.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(lowOperations, 1);
  assert.equal((await getCommercialAccount(lowUser.id, lowUser.role)).balance, 0);
  const balances = await query<{ negative: number }>(
    `SELECT count(*)::int AS negative
     FROM ai_credit_lots
     WHERE user_id = $1 AND points_remaining < 0`,
    [lowUser.id],
  );
  assert.equal(balances.rows[0]?.negative, 0);
});

test("预算熔断与过期预占释放", async () => {
  const budgetUser = await newUser("commerce-budget");
  const originalUserBudget = process.env.AI_USER_DAILY_BUDGET_CNY;
  process.env.AI_USER_DAILY_BUDGET_CNY = "0.25";
  try {
    await assert.rejects(
      withAiCharge(
        {
          userId: budgetUser.id,
          role: "seeker",
          feature: "interview_answer",
          idempotencyKey: `budget-${Date.now()}`,
        },
        async () => "never",
      ),
      (error: unknown) =>
        error instanceof Error &&
        "code" in error &&
        (error as { code?: string }).code === "AI_BUDGET_EXCEEDED",
    );
  } finally {
    if (originalUserBudget === undefined) {
      delete process.env.AI_USER_DAILY_BUDGET_CNY;
    } else {
      process.env.AI_USER_DAILY_BUDGET_CNY = originalUserBudget;
    }
  }
  const budgetAudit = await query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM audit_logs
     WHERE action = 'ai.budget_denied' AND target_id = $1`,
    [budgetUser.id],
  );
  assert.ok((budgetAudit.rows[0]?.count ?? 0) >= 1);

  const expiryUser = await newUser("commerce-expiry");
  await getCommercialAccount(expiryUser.id, expiryUser.role);
  const charge = await beginAiCharge({
    userId: expiryUser.id,
    role: "seeker",
    feature: "interview_answer",
    idempotencyKey: `expiry-${Date.now()}`,
  });
  assert.equal(
    (await getCommercialAccount(expiryUser.id, expiryUser.role)).balance,
    39,
  );
  await query(
    `UPDATE ai_quota_reservations
     SET expires_at = now() - interval '1 minute'
     WHERE request_id = $1`,
    [charge.requestId],
  );
  const released = await releaseExpiredReservations(50);
  assert.ok(released.released >= 1);
  const reservation = await query<{ status: string }>(
    `SELECT status FROM ai_quota_reservations WHERE request_id = $1`,
    [charge.requestId],
  );
  assert.equal(reservation.rows[0]?.status, "expired");
  assert.equal(
    (await getCommercialAccount(expiryUser.id, expiryUser.role)).balance,
    40,
  );
});

test("灰度与回滚开关：off/shadow 不阻断也不扣点，可恢复旧行为", async () => {
  const user = await newUser("commerce-mode");
  await getCommercialAccount(user.id, user.role);
  await adminAdjustCredits({
    userId: user.id,
    points: -40,
    reason: "回滚演练前清空可用点数",
    actorId: user.id,
  });
  assert.equal((await getCommercialAccount(user.id, user.role)).balance, 0);
  const originalMode = process.env.BILLING_MODE;
  try {
    process.env.BILLING_MODE = "off";
    await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "interview_answer",
        idempotencyKey: `mode-off-${Date.now()}`,
      },
      async () => "off-ok",
    );
    assert.equal((await getCommercialAccount(user.id, user.role)).balance, 0);

    process.env.BILLING_MODE = "shadow";
    await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "interview_answer",
        idempotencyKey: `mode-shadow-${Date.now()}`,
      },
      async () => "shadow-ok",
    );
    assert.equal((await getCommercialAccount(user.id, user.role)).balance, 0);
    const reservations = await query<{ billing_mode: string; status: string }>(
      `SELECT billing_mode, status
       FROM ai_quota_reservations
       WHERE user_id = $1 AND feature_code = 'interview_answer'
       ORDER BY created_at DESC
       LIMIT 2`,
      [user.id],
    );
    assert.deepEqual(
      new Set(reservations.rows.map((row) => row.billing_mode)),
      new Set(["off", "shadow"]),
    );
    assert.ok(reservations.rows.every((row) => row.status === "settled"));
  } finally {
    if (originalMode === undefined) delete process.env.BILLING_MODE;
    else process.env.BILLING_MODE = originalMode;
  }
});
