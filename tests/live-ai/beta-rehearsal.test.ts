import assert from "node:assert/strict";
import test, { after } from "node:test";

import pg from "pg";

import {
  TEST_DATABASE_URL,
  cleanupTestUsers,
  registerTestUser,
  request,
  testEmail,
  uploadResume,
  type TestUser,
} from "../helpers/api";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

test(
  "真实内测彩排：5 个邀请账号注册、上传、真实 AI 诊断、扣点、反馈且管理员可见",
  { timeout: 420_000 },
  async () => {
    const admin = await registerTestUser("live-rehearsal-admin", "seeker", {
      name: "真实彩排运营管理员",
    });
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

    for (let index = 1; index <= 5; index += 1) {
      const email = testEmail(`live-rehearsal-${index}`, "seeker");
      const invite = await request("/api/ops/invites", {
        method: "POST",
        cookie: admin.cookie,
        body: {
          email,
          expiresInDays: 7,
          note: `真实 AI 彩排账号 ${index}`,
        },
      });
      assert.equal(
        invite.status,
        201,
        `彩排账号 ${index} 邀请码创建失败：${invite.status}`,
      );
      const inviteCode = invite.json?.data?.code as string;
      assert.ok(inviteCode, `彩排账号 ${index} 未返回邀请码`);

      const seeker = await registerTestUser(`live-rehearsal-${index}`, "seeker", {
        email,
        inviteCode,
        name: `真实彩排用户 ${index}`,
      });
      users.push(seeker);
      const upload = await uploadResume(
        "seeker",
        seeker.cookie,
        "seeker_resume.docx",
      );
      assert.equal(upload.status, 201, `彩排账号 ${index} 上传失败`);
      const resumeId = upload.json?.resumeId as string;
      assert.match(resumeId, /^[0-9a-f-]{36}$/i);

      let diagnosis = await request("/api/job-seekers/resume-deep-analysis", {
        method: "POST",
        cookie: seeker.cookie,
        body: { resumeId },
        timeoutMs: 240_000,
      });
      if (diagnosis.status !== 200) {
        console.warn(
          `[live-ai] rehearsal account ${index} first diagnosis status=${diagnosis.status} code=${diagnosis.json?.error?.code ?? "unknown"}; retrying once`,
        );
        diagnosis = await request("/api/job-seekers/resume-deep-analysis", {
          method: "POST",
          cookie: seeker.cookie,
          body: { resumeId },
          timeoutMs: 240_000,
        });
      }
      assert.equal(
        diagnosis.status,
        200,
        `彩排账号 ${index} 诊断失败：${diagnosis.status} ${diagnosis.json?.error?.code ?? ""}`,
      );
      assert.equal(diagnosis.json?.ok, true);
      const tokens = diagnosis.json?.data?.meta?.usage?.totalTokens;
      assert.equal(typeof tokens, "number");

      const wallet = await request("/api/account/commercial", {
        cookie: seeker.cookie,
      });
      assert.equal(wallet.status, 200);
      assert.equal(wallet.json?.data?.balance, 36);

      const feedback = await request("/api/feedback", {
        method: "POST",
        cookie: seeker.cookie,
        body: {
          category: "experience",
          rating: 4,
          message: `真实 AI 彩排账号 ${index}：已完成简历诊断并能在额度页看到扣点。`,
          pagePath: "/job-seekers/resume-analysis",
        },
      });
      assert.equal(feedback.status, 201, `彩排账号 ${index} 反馈失败`);

      const visible = await request(
        `/api/ops/users?q=${encodeURIComponent(email)}`,
        { cookie: admin.cookie },
      );
      assert.equal(visible.status, 200, `彩排账号 ${index} 管理员搜索失败`);
      assert.equal(visible.json?.data?.[0]?.id, seeker.id);
      assert.equal(visible.json?.data?.[0]?.email, email);
      console.log(
        `[live-ai] rehearsal account=${index} invite+register ok diagnosis ok totalTokens=${tokens} pointsLeft=36 feedback ok adminVisible ok`,
      );
    }
  },
);
