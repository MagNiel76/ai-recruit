import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test, { after } from "node:test";

import pg from "pg";

import {
  TEST_DATABASE_URL,
  TEST_PASSWORD,
  RUN_ID,
  cleanupTestUsers,
  registerTestUser,
  request,
  testEmail,
  type TestUser,
} from "../helpers/api";

const users: TestUser[] = [];
const cleanupVersions: string[] = [];

after(async () => {
  await cleanupTestUsers(users);
  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    if (cleanupVersions.length > 0) {
      await db.query("DELETE FROM ai_price_versions WHERE version = ANY($1::text[])", [
        cleanupVersions,
      ]);
    }
  } finally {
    await db.end();
  }
});

async function makeAdmin(suffix: string) {
  const admin = await registerTestUser(suffix, "seeker");
  users.push(admin);
  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      `INSERT INTO admin_memberships (user_id, role, status)
       VALUES ($1, 'owner', 'active')
       ON CONFLICT (user_id) DO UPDATE SET role = 'owner', status = 'active'`,
      [admin.id],
    );
  } finally {
    await db.end();
  }
  return admin;
}

function base32Decode(input: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const character of input.replace(/=+$/g, "").toUpperCase()) {
    const index = alphabet.indexOf(character);
    if (index < 0) throw new Error("invalid base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function totp(secret: string) {
  const step = Math.floor(Date.now() / 1000 / 30);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

test("管理员 MFA：启用后密码登录被拦截，恢复码可登录，关闭后恢复", async () => {
  const admin = await makeAdmin("phase6-mfa");
  const setup = await request("/api/auth/mfa/setup", {
    method: "POST",
    cookie: admin.cookie,
    body: { password: TEST_PASSWORD },
  });
  assert.equal(setup.status, 200);
  const secret = setup.json?.data?.secret as string;
  assert.match(secret, /^[A-Z2-7]{16,}$/);
  assert.ok(setup.json?.data?.otpauthUri?.startsWith("otpauth://totp/"));

  const enrollmentCode = totp(secret);
  const enabled = await request("/api/auth/mfa/enable", {
    method: "POST",
    cookie: admin.cookie,
    body: { code: enrollmentCode },
  });
  assert.equal(enabled.status, 200);
  assert.equal(enabled.json?.data?.enabled, true);
  const recoveryCodes = enabled.json?.data?.recoveryCodes as string[];
  assert.equal(recoveryCodes.length, 8);

  const passwordOnly = await request("/api/auth/login", {
    method: "POST",
    body: { email: admin.email, password: TEST_PASSWORD },
  });
  assert.equal(passwordOnly.status, 401);
  assert.equal(passwordOnly.json?.error?.code, "MFA_REQUIRED");

  const replay = await request("/api/auth/login", {
    method: "POST",
    body: {
      email: admin.email,
      password: TEST_PASSWORD,
      mfaCode: enrollmentCode,
    },
  });
  assert.equal(replay.status, 401);
  assert.equal(replay.json?.error?.code, "MFA_INVALID");

  const recoveryLogin = await request("/api/auth/login", {
    method: "POST",
    body: {
      email: admin.email,
      password: TEST_PASSWORD,
      mfaCode: recoveryCodes[0],
    },
  });
  assert.equal(recoveryLogin.status, 200);
  assert.ok(recoveryLogin.headers.get("set-cookie")?.includes("ai_recruit_session="));

  const disabled = await request("/api/auth/mfa/disable", {
    method: "POST",
    cookie: admin.cookie,
    body: { password: TEST_PASSWORD, code: recoveryCodes[1] },
  });
  assert.equal(disabled.status, 200);
  const loginAgain = await request("/api/auth/login", {
    method: "POST",
    body: { email: admin.email, password: TEST_PASSWORD },
  });
  assert.equal(loginAgain.status, 200);
});

test("数据导出与注销：个人业务数据删除，财务与审计去标识化保留", async () => {
  const admin = await makeAdmin("phase6-retention-admin");
  const user = await registerTestUser("phase6-retention-user", "seeker");
  users.push(user);

  const order = await request("/api/ops/orders", {
    method: "POST",
    cookie: admin.cookie,
    body: { userId: user.id, points: 5, amountCents: 500 },
  });
  assert.equal(order.status, 201);
  const orderId = order.json?.data?.id as string;
  const confirmed = await request("/api/ops/orders", {
    method: "PATCH",
    cookie: admin.cookie,
    body: { id: orderId, action: "confirm", paymentRef: "EXPORT-TEST" },
  });
  assert.equal(confirmed.status, 200);
  const feedback = await request("/api/feedback", {
    method: "POST",
    cookie: user.cookie,
    body: { category: "other", rating: 5, message: "导出与注销测试反馈" },
  });
  assert.equal(feedback.status, 201);

  const exported = await request("/api/auth/export", { cookie: user.cookie });
  assert.equal(exported.status, 200);
  assert.equal(exported.json?.ok, true);
  assert.equal(exported.json?.data?.user?.email, user.email);
  assert.equal(exported.json?.data?.orders?.length, 1);
  assert.ok(exported.json?.data?.feedback?.length === 1);
  assert.equal(exported.json?.data?.password_hash, undefined);
  assert.ok(!exported.text.includes("password_hash"));
  assert.ok(!exported.text.includes("secret_ciphertext"));
  assert.ok(exported.headers.get("content-disposition")?.includes("attachment"));

  const deleted = await request("/api/auth/account", {
    method: "DELETE",
    cookie: user.cookie,
    body: { password: user.password },
  });
  assert.equal(deleted.status, 200);

  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    const result = await db.query<{
      users: number;
      orders: number;
      order_user_null: number;
      retained_transactions: number;
      retained_audit: number;
      deletions: number;
      feedback: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM users WHERE id = $1) AS users,
         (SELECT count(*)::int FROM billing_orders WHERE id = $2) AS orders,
         (SELECT count(*)::int FROM billing_orders WHERE id = $2 AND user_id IS NULL) AS order_user_null,
         (SELECT count(*)::int FROM ai_credit_transactions
          WHERE idempotency_key = $3 AND user_id IS NULL) AS retained_transactions,
         (SELECT count(*)::int FROM audit_logs
          WHERE action = 'account.delete' AND target_id = $1::text AND actor_user_id IS NULL) AS retained_audit,
         (SELECT count(*)::int FROM account_deletions WHERE subject_ref = $4) AS deletions,
         (SELECT count(*)::int FROM feedback_submissions WHERE user_id = $1) AS feedback`,
      [
        user.id,
        orderId,
        `order_grant:${orderId}`,
        createHash("sha256").update(user.id).digest("hex"),
      ],
    );
    const row = result.rows[0];
    assert.equal(row?.users, 0);
    assert.equal(row?.orders, 1);
    assert.equal(row?.order_user_null, 1);
    assert.equal(row?.retained_transactions, 1);
    assert.equal(row?.retained_audit, 1);
    assert.equal(row?.deletions, 1);
    assert.equal(row?.feedback, 0);
  } finally {
    await db.end();
  }
});

test("产品事件：客户端匿名事件入库，注册与反馈产生第一方漏斗事件", async () => {
  const visitorId = `phase6-${RUN_ID}`;
  const clientEvent = await request("/api/events", {
    method: "POST",
    body: { eventName: "page_view_home", visitorId, path: "/" },
  });
  assert.equal(clientEvent.status, 200);
  const user = await registerTestUser("phase6-funnel", "seeker");
  users.push(user);
  const feedback = await request("/api/feedback", {
    method: "POST",
    cookie: user.cookie,
    body: { category: "other", message: "漏斗事件测试反馈内容" },
  });
  assert.equal(feedback.status, 201);
  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    const result = await db.query<{ event_name: string; count: number }>(
      `SELECT event_name, count(*)::int AS count
       FROM product_events
       WHERE visitor_id = $1 OR user_id = $2
       GROUP BY event_name`,
      [visitorId, user.id],
    );
    const map = new Map(result.rows.map((row) => [row.event_name, row.count]));
    assert.ok((map.get("page_view_home") ?? 0) >= 1);
    assert.ok((map.get("register_completed") ?? 0) >= 1);
    assert.ok((map.get("feedback_submitted") ?? 0) >= 1);
  } finally {
    await db.end();
  }
});

test("分布式限流：共享数据库窗口计数并返回 429 与 Retry-After", async () => {
  const email = testEmail("phase6-rate-limit", "seeker");
  let lastStatus = 0;
  let lastHeaders: Headers | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await request("/api/auth/password/forgot", {
      method: "POST",
      body: { email },
    });
    lastStatus = response.status;
    lastHeaders = response.headers;
  }
  assert.equal(lastStatus, 429);
  assert.ok(Number(lastHeaders?.get("retry-after") ?? 0) >= 1);
  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    const row = await db.query<{ hits: number }>(
      `SELECT hits FROM rate_limit_buckets
       WHERE bucket_key = $1 AND expires_at > now()
       ORDER BY window_start DESC LIMIT 1`,
      [`auth:forgot:email:${email}`],
    );
    assert.ok((row.rows[0]?.hits ?? 0) >= 3);
  } finally {
    await db.end();
  }
});

test("AI 价格版本：管理员创建、启用并恢复默认版本", async () => {
  const admin = await makeAdmin("phase6-pricing-admin");
  const before = await request("/api/ops/pricing", { cookie: admin.cookie });
  assert.equal(before.status, 200);
  const original = before.json.data.find(
    (row: { active: boolean }) => row.active,
  );
  assert.ok(original);
  const testVersion = `test-${RUN_ID}`;
  cleanupVersions.push(testVersion);
  const created = await request("/api/ops/pricing", {
    method: "POST",
    cookie: admin.cookie,
    body: {
      version: testVersion,
      modelPrices: original.modelPrices,
      sourceUrl: "https://example.invalid/pricing-test",
      notes: "仅用于测试，测试后恢复默认版本",
      activate: true,
    },
  });
  assert.equal(created.status, 201);
  assert.equal(
    created.json.data.find((row: { active: boolean }) => row.active)?.version,
    testVersion,
  );
  const restored = await request("/api/ops/pricing", {
    method: "PATCH",
    cookie: admin.cookie,
    body: { version: original.version },
  });
  assert.equal(restored.status, 200);
  assert.equal(
    restored.json.data.find((row: { active: boolean }) => row.active)?.version,
    original.version,
  );
});

test("内测邀请码：管理员批量生成多个可用邀请码", async () => {
  const admin = await makeAdmin("phase6-invite-batch");
  const created = await request("/api/ops/invites/batch", {
    method: "POST",
    cookie: admin.cookie,
    body: {
      count: 3,
      expiresInDays: 7,
      note: `批量内测运营测试 ${RUN_ID}`,
    },
  });
  assert.equal(created.status, 201);
  const codes = created.json?.data?.invites?.map(
    (item: { code: string }) => item.code,
  ) as string[];
  assert.equal(codes.length, 3);
  assert.equal(new Set(codes).size, 3);
  assert.ok(codes.every((code) => code.length >= 8));
});
