import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test, { after } from "node:test";

import pg from "pg";

import {
  TEST_DATABASE_URL,
  TEST_PASSWORD,
  cleanupTestUsers,
  registerTestUser,
  request,
  type TestUser,
} from "../helpers/api";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

import { AuthServiceError, registerAccount } from "@/lib/server/auth";
import { query } from "@/lib/server/db";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

async function makeAdmin(userId: string) {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `INSERT INTO admin_memberships (user_id, role, status)
       VALUES ($1, 'owner', 'active')
       ON CONFLICT (user_id) DO UPDATE SET role = 'owner', status = 'active'`,
      [userId],
    );
  } finally {
    await client.end();
  }
}

test("运营后台权限、审计、人工点数调整与反馈处理形成闭环", async () => {
  const [admin, normal] = await Promise.all([
    registerTestUser("ops-admin", "seeker"),
    registerTestUser("ops-normal", "seeker"),
  ]);
  users.push(admin, normal);
  await makeAdmin(admin.id);

  const denied = await request("/api/ops/users", { cookie: normal.cookie });
  assert.equal(denied.status, 403);
  assert.equal(denied.json?.error?.code, "ADMIN_FORBIDDEN");

  const allowed = await request("/api/ops/users", { cookie: admin.cookie });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.json?.ok, true);
  assert.ok(
    allowed.json.data.some((user: { id: string }) => user.id === normal.id),
  );

  const before = await request("/api/account/commercial", {
    cookie: normal.cookie,
  });
  assert.equal(before.status, 200);
  assert.equal(before.json?.data?.balance, 40);

  const adjust = await request("/api/ops/credits", {
    method: "POST",
    cookie: admin.cookie,
    body: { userId: normal.id, points: 5, reason: "内测体验发放" },
  });
  assert.equal(adjust.status, 200);
  const afterGrant = await request("/api/account/commercial", {
    cookie: normal.cookie,
  });
  assert.equal(afterGrant.json?.data?.balance, 45);

  const audit = await query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM audit_logs
     WHERE action = 'credits.adjust' AND target_id = $1`,
    [normal.id],
  );
  assert.ok((audit.rows[0]?.count ?? 0) >= 1);

  const feedbackResponse = await request("/api/feedback", {
    method: "POST",
    cookie: normal.cookie,
    body: {
      category: "experience",
      rating: 4,
      message: "上传简历后的引导很清楚，希望增加历史分页。",
      pagePath: "/job-seekers/resume?secret=not-stored#fragment",
      contactConsent: false,
      contactEmail: "should-not-be-stored@example.com",
    },
  });
  assert.equal(feedbackResponse.status, 201);
  const feedbackId = feedbackResponse.json?.data?.id as string;
  assert.ok(feedbackId);

  const stored = await query<{
    page_path: string;
    contact_email: string | null;
    contact_consent: boolean;
    rating: number;
  }>(
    `SELECT page_path, contact_email, contact_consent, rating
     FROM feedback_submissions WHERE id = $1`,
    [feedbackId],
  );
  assert.equal(stored.rows[0]?.page_path, "/job-seekers/resume");
  assert.equal(stored.rows[0]?.contact_email, null);
  assert.equal(stored.rows[0]?.contact_consent, false);
  assert.equal(stored.rows[0]?.rating, 4);

  const forbiddenTriage = await request("/api/ops/feedback", {
    method: "PATCH",
    cookie: normal.cookie,
    body: { id: feedbackId, status: "triaged", adminNote: "越权" },
  });
  assert.equal(forbiddenTriage.status, 403);

  const triage = await request("/api/ops/feedback", {
    method: "PATCH",
    cookie: admin.cookie,
    body: { id: feedbackId, status: "triaged", adminNote: "已确认，排期处理" },
  });
  assert.equal(triage.status, 200);
  const updated = await query<{ status: string; admin_note: string | null }>(
    `SELECT status, admin_note FROM feedback_submissions WHERE id = $1`,
    [feedbackId],
  );
  assert.equal(updated.rows[0]?.status, "triaged");
  assert.equal(updated.rows[0]?.admin_note, "已确认，排期处理");
});

test("邀请码只存哈希，绑定邮箱后在邀请制注册中一次性消费", async () => {
  const admin = await registerTestUser("invite-admin", "seeker");
  users.push(admin);
  await makeAdmin(admin.id);
  const inviteEmail = `qa+${process.env.TEST_RUN_ID}-invited-seeker@qa.invalid`;

  const created = await request("/api/ops/invites", {
    method: "POST",
    cookie: admin.cookie,
    body: { email: inviteEmail, expiresInDays: 7, note: "邀请制测试" },
  });
  assert.equal(created.status, 201);
  const code = created.json?.data?.code as string;
  const inviteId = created.json?.data?.id as string;
  assert.ok(code && inviteId);

  const stored = await query<{
    code_hash: string;
    code_prefix: string;
    email: string | null;
    status: string;
  }>(
    `SELECT code_hash, code_prefix, email, status
     FROM beta_invites WHERE id = $1`,
    [inviteId],
  );
  assert.equal(
    stored.rows[0]?.code_hash,
    createHash("sha256").update(code).digest("hex"),
  );
  assert.notEqual(stored.rows[0]?.code_hash, code);
  assert.equal(stored.rows[0]?.email, inviteEmail);
  assert.equal(stored.rows[0]?.status, "active");

  const original = process.env.BETA_INVITE_REQUIRED;
  process.env.BETA_INVITE_REQUIRED = "true";
  try {
    const registered = await registerAccount({
      email: inviteEmail,
      password: TEST_PASSWORD,
      name: "邀请测试用户",
      role: "seeker",
      title: "数据分析师",
      acceptTerms: true,
      acceptPrivacy: true,
      acceptAiProcessing: true,
      inviteCode: code,
    });
    users.push({
      id: registered.user.id,
      email: inviteEmail,
      password: TEST_PASSWORD,
      role: "seeker",
      cookie: "",
    });
    const used = await query<{ status: string; used_by_user_id: string | null }>(
      `SELECT status, used_by_user_id FROM beta_invites WHERE id = $1`,
      [inviteId],
    );
    assert.equal(used.rows[0]?.status, "used");
    assert.equal(used.rows[0]?.used_by_user_id, registered.user.id);

    let failure: unknown = null;
    try {
      await registerAccount({
        email: `qa+${process.env.TEST_RUN_ID}-invited2-seeker@qa.invalid`,
        password: TEST_PASSWORD,
        name: "重复邀请测试",
        role: "seeker",
        acceptTerms: true,
        acceptPrivacy: true,
        acceptAiProcessing: true,
        inviteCode: code,
      });
    } catch (error) {
      failure = error;
    }
    assert.ok(failure instanceof AuthServiceError);
    assert.equal(failure.code, "INVALID_INVITE");
  } finally {
    if (original === undefined) delete process.env.BETA_INVITE_REQUIRED;
    else process.env.BETA_INVITE_REQUIRED = original;
  }
});
