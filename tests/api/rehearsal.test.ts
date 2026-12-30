import assert from "node:assert/strict";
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
  uploadResume,
  type TestUser,
} from "../helpers/api";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

import { registerAccount } from "@/lib/server/auth";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

test(
  "邀请制内测彩排：5 个独立账号完成邀请注册、上传、额度查看、反馈与管理员可见",
  { timeout: 180_000 },
  async () => {
    const admin = await registerTestUser("rehearsal-admin", "seeker");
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

      const originalInviteRequired = process.env.BETA_INVITE_REQUIRED;
      process.env.BETA_INVITE_REQUIRED = "true";
      try {
        for (let index = 1; index <= 5; index += 1) {
          const email = testEmail(`rehearsal-${index}`, "seeker");
          const invite = await request("/api/ops/invites", {
            method: "POST",
            cookie: admin.cookie,
            body: { email, expiresInDays: 7, note: `内测彩排账号 ${index}` },
          });
          assert.equal(invite.status, 201, `邀请码创建失败：${invite.status}`);
          const code = invite.json?.data?.code as string;
          assert.ok(code);

          let registered: Awaited<ReturnType<typeof registerAccount>>;
          try {
            registered = await registerAccount({
              email,
              password: TEST_PASSWORD,
              name: `彩排用户 ${index}`,
              role: "seeker",
              title: "数据分析师",
              acceptTerms: true,
              acceptPrivacy: true,
              acceptAiProcessing: true,
              inviteCode: code,
            });
          } catch (error) {
            const code =
              error && typeof error === "object" && "code" in error
                ? String((error as { code?: unknown }).code)
                : "unknown";
            throw new Error(`彩排账号 ${index} 邀请注册失败：${code}`);
          }
          const user: TestUser = {
            id: registered.user.id,
            email,
            password: TEST_PASSWORD,
            role: "seeker",
            cookie: `ai_recruit_session=${registered.token}`,
          };
          users.push(user);

          const upload = await uploadResume(
            "seeker",
            user.cookie,
            "seeker_resume.docx",
          );
          assert.equal(upload.status, 201, `彩排账号 ${index} 上传失败`);

          const wallet = await request("/api/account/commercial", {
            cookie: user.cookie,
          });
          assert.equal(wallet.status, 200);
          assert.equal(wallet.json?.data?.balance, 40);

          const feedback = await request("/api/feedback", {
            method: "POST",
            cookie: user.cookie,
            body: {
              category: index === 5 ? "bug" : "experience",
              rating: index % 5 + 1,
              message: `内测彩排反馈 ${index}：已成功进入求职者工作台并查看自己的简历与额度。`,
              pagePath: "/job-seekers/resume",
            },
          });
          assert.equal(feedback.status, 201, `彩排账号 ${index} 反馈失败`);

          const visible = await request(
            `/api/ops/users?q=${encodeURIComponent(email)}`,
            { cookie: admin.cookie },
          );
          assert.equal(visible.status, 200);
          assert.equal(visible.json?.data?.[0]?.id, user.id);
          assert.equal(visible.json?.data?.[0]?.email, email);
        }

        const counts = await db.query<{
          users: number;
          resumes: number;
          feedback: number;
        }>(
          `SELECT
             (SELECT count(*)::int FROM users
              WHERE email LIKE $1 AND id <> $2) AS users,
             (SELECT count(*)::int FROM resumes r
              JOIN users u ON u.id = r.owner_id
              WHERE u.email LIKE $1 AND u.id <> $2) AS resumes,
             (SELECT count(*)::int FROM feedback_submissions f
              JOIN users u ON u.id = f.user_id
              WHERE u.email LIKE $1 AND u.id <> $2) AS feedback`,
          [`qa+${RUN_ID}-rehearsal-%`, admin.id],
        );
        assert.equal(counts.rows[0]?.users, 5);
        assert.equal(counts.rows[0]?.resumes, 5);
        assert.equal(counts.rows[0]?.feedback, 5);
      } finally {
        if (originalInviteRequired === undefined) {
          delete process.env.BETA_INVITE_REQUIRED;
        } else {
          process.env.BETA_INVITE_REQUIRED = originalInviteRequired;
        }
      }
    } finally {
      await db.end();
    }
  },
);
