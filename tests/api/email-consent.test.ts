import assert from "node:assert/strict";
import test, { after, before } from "node:test";

import {
  RUN_ID,
  cleanupTestUsers,
  registerTestUser,
  request,
  testEmail,
  uploadResume,
  type TestUser,
} from "../helpers/api";
import { waitForMailLink } from "../helpers/mail";

let resendUser: TestUser;
let resetUser: TestUser;
let consentUser: TestUser;

before(async () => {
  [resendUser, resetUser, consentUser] = await Promise.all([
    registerTestUser("mail-resend", "seeker"),
    registerTestUser("mail-reset", "seeker"),
    registerTestUser("consent", "seeker"),
  ]);
});

after(async () => {
  await cleanupTestUsers([resendUser, resetUser, consentUser].filter(Boolean));
});

test("验证邮件重发会撤销旧链接，只有新令牌可完成邮箱验证", async () => {
  const first = await waitForMailLink({
    to: resendUser.email,
    kind: "verify-email",
  });
  const meBefore = await request("/api/auth/me", {
    cookie: resendUser.cookie,
  });
  assert.equal(meBefore.status, 200);
  assert.equal(meBefore.json?.user?.emailVerifiedAt, null);
  assert.equal(meBefore.json?.user?.emailVerificationRequired, false);

  const resend = await request("/api/auth/email/verification/resend", {
    method: "POST",
    cookie: resendUser.cookie,
  });
  assert.equal(resend.status, 200);
  assert.equal(resend.json?.sent, true);

  const second = await waitForMailLink({
    to: resendUser.email,
    kind: "verify-email",
  });
  assert.notEqual(first.token, second.token);

  const oldToken = await request(
    "/api/auth/email/verification/confirm",
    {
      method: "POST",
      body: { token: first.token },
    },
  );
  assert.equal(oldToken.status, 400);
  assert.equal(oldToken.json?.error?.code, "INVALID_TOKEN");

  const confirmed = await request(
    "/api/auth/email/verification/confirm",
    {
      method: "POST",
      body: { token: second.token },
    },
  );
  assert.equal(confirmed.status, 200);
  const meAfter = await request("/api/auth/me", {
    cookie: resendUser.cookie,
  });
  assert.ok(meAfter.json?.user?.emailVerifiedAt);

  const repeated = await request(
    "/api/auth/email/verification/confirm",
    {
      method: "POST",
      body: { token: second.token },
    },
  );
  assert.equal(repeated.status, 400);
  assert.equal(repeated.json?.error?.code, "INVALID_TOKEN");

  const resendVerified = await request(
    "/api/auth/email/verification/resend",
    { method: "POST", cookie: resendUser.cookie },
  );
  assert.equal(resendVerified.status, 200);
  assert.equal(resendVerified.json?.alreadyVerified, true);
});

test("密码找回使用邮件一次性令牌，重置后撤销旧密码和全部会话", async () => {
  const secondLogin = await request("/api/auth/login", {
    method: "POST",
    body: { email: resetUser.email, password: resetUser.password },
  });
  assert.equal(secondLogin.status, 200);
  const secondCookie = secondLogin.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .find((value) => value.startsWith("ai_recruit_session="));
  assert.ok(secondCookie);

  const forgot = await request("/api/auth/password/forgot", {
    method: "POST",
    body: { email: resetUser.email },
  });
  assert.equal(forgot.status, 202);
  const mail = await waitForMailLink({
    to: resetUser.email,
    kind: "reset-password",
  });

  const newPassword = "QaReset!876543";
  const reset = await request("/api/auth/password/reset", {
    method: "POST",
    body: { token: mail.token, newPassword },
  });
  assert.equal(reset.status, 200);

  assert.equal(
    (
      await request("/api/auth/login", {
        method: "POST",
        body: { email: resetUser.email, password: resetUser.password },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await request("/api/auth/login", {
        method: "POST",
        body: { email: resetUser.email, password: newPassword },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request("/api/auth/me", { cookie: resetUser.cookie })).status,
    401,
  );
  assert.equal(
    (await request("/api/auth/me", { cookie: secondCookie! })).status,
    401,
  );

  const reused = await request("/api/auth/password/reset", {
    method: "POST",
    body: { token: mail.token, newPassword: "QaAnother!456789" },
  });
  assert.equal(reused.status, 400);
  assert.equal(reused.json?.error?.code, "INVALID_TOKEN");

  const unknownEmail = testEmail("mail-reset-missing", "seeker");
  const missing = await request("/api/auth/password/forgot", {
    method: "POST",
    body: { email: unknownEmail },
  });
  assert.equal(missing.status, 202);
  assert.match(missing.json?.message ?? "", /如果该邮箱已注册/);
});

test("注册必须同意协议、隐私与 AI 授权；撤回后阻止新 AI 调用", async () => {
  const rejected = await request("/api/auth/register", {
    method: "POST",
    body: {
      email: testEmail("consent-missing", "seeker"),
      password: "QaPass!234567",
      name: "未授权用户",
      role: "seeker",
    },
  });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.json?.error?.code, "INVALID_INPUT");

  const me = await request("/api/auth/me", { cookie: consentUser.cookie });
  assert.equal(me.json?.user?.termsAccepted, true);
  assert.equal(me.json?.user?.privacyAccepted, true);
  assert.equal(me.json?.user?.aiConsentGranted, true);

  const withdraw = await request("/api/auth/consents/ai-processing", {
    method: "DELETE",
    cookie: consentUser.cookie,
  });
  assert.equal(withdraw.status, 200);
  assert.equal(withdraw.json?.user?.aiConsentGranted, false);

  const upload = await uploadResume(
    "seeker",
    consentUser.cookie,
    "seeker_resume.docx",
  );
  assert.equal(upload.status, 201);
  const resumeId = upload.json?.resumeId;
  const blocked = await request("/api/job-seekers/resume-deep-analysis", {
    method: "POST",
    cookie: consentUser.cookie,
    body: { resumeId },
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json?.error?.code, "AI_CONSENT_REQUIRED");

  const accepted = await request("/api/auth/consents", {
    method: "POST",
    cookie: consentUser.cookie,
    body: {
      acceptTerms: true,
      acceptPrivacy: true,
      acceptAiProcessing: true,
    },
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json?.user?.aiConsentGranted, true);
  assert.ok(RUN_ID);
});
