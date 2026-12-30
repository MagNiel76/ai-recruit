import assert from "node:assert/strict";
import test, { after, before } from "node:test";

import {
  BASE_URL,
  RUN_ID,
  TEST_PASSWORD,
  cleanupTestUsers,
  registerTestUser,
  request,
  testEmail,
  uploadResume,
  type TestUser,
} from "../helpers/api";

let seeker: TestUser;
let recruiter: TestUser;
let otherSeeker: TestUser;
let otherRecruiter: TestUser;
let deleteUser: TestUser;
let seekerResumeId = "";
let recruiterResumeId = "";
let jobId = "";

before(async () => {
  [seeker, recruiter, otherSeeker, otherRecruiter, deleteUser] =
    await Promise.all([
      registerTestUser("foundation-seeker", "seeker"),
      registerTestUser("foundation-recruiter", "recruiter"),
      registerTestUser("foundation-other-seeker", "seeker"),
      registerTestUser("foundation-other-recruiter", "recruiter"),
      registerTestUser("foundation-delete", "seeker"),
    ]);
});

after(async () => {
  await cleanupTestUsers(
    [seeker, recruiter, otherSeeker, otherRecruiter, deleteUser].filter(Boolean),
  );
});

test("公共页面可访问且带有基础安全头", async () => {
  const response = await request("/login");
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-security-policy") ?? "",
    /frame-ancestors 'none'/,
  );
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("x-powered-by"), null);

  const protectedPage = await request("/account");
  assert.equal(protectedPage.status, 307);
  assert.equal(protectedPage.headers.get("location"), "/login");
});

test("源码同源校验拒绝无来源与跨站写请求", async () => {
  const noOrigin = await request("/api/auth/logout", {
    method: "POST",
    cookie: seeker.cookie,
    origin: null,
  });
  assert.equal(noOrigin.status, 403);
  assert.equal(noOrigin.json?.error?.code, "ORIGIN_REQUIRED");

  const evil = await request("/api/auth/profile", {
    method: "PATCH",
    cookie: seeker.cookie,
    origin: "evil",
    body: { name: "被篡改" },
  });
  assert.equal(evil.status, 403);
  assert.equal(evil.json?.error?.code, "CROSS_SITE_REQUEST");

  const me = await request("/api/auth/me", { cookie: seeker.cookie });
  assert.equal(me.status, 200);
  assert.notEqual(me.json?.user?.name, "被篡改");
});

test("注册、角色读取与资料修改使用真实数据库和会话", async () => {
  const me = await request("/api/auth/me", { cookie: seeker.cookie });
  assert.equal(me.status, 200);
  assert.equal(me.json?.user?.role, "seeker");
  assert.equal(me.json?.user?.email, seeker.email);

  const updated = await request("/api/auth/profile", {
    method: "PATCH",
    cookie: seeker.cookie,
    body: { name: "QA 求职者", title: "高级数据分析师" },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json?.user?.name, "QA 求职者");
  assert.equal(updated.json?.user?.role, "seeker");

  const readBack = await request("/api/auth/me", { cookie: seeker.cookie });
  assert.equal(readBack.json?.user?.title, "高级数据分析师");
});

test("修改密码后当前会话保留，其他会话和旧密码立即失效", async () => {
  const login = await request("/api/auth/login", {
    method: "POST",
    body: { email: otherSeeker.email, password: TEST_PASSWORD },
  });
  assert.equal(login.status, 200);
  const secondCookie = login.headers.getSetCookie()
    .map((item) => item.split(";")[0])
    .find((item) => item.startsWith("ai_recruit_session="));
  assert.ok(secondCookie);

  const changed = await request("/api/auth/password", {
    method: "POST",
    cookie: otherSeeker.cookie,
    body: {
      currentPassword: TEST_PASSWORD,
      newPassword: "QaNewPass!987654",
    },
  });
  assert.equal(changed.status, 200);
  otherSeeker.password = "QaNewPass!987654";

  assert.equal(
    (await request("/api/auth/me", { cookie: otherSeeker.cookie })).status,
    200,
  );
  assert.equal(
    (await request("/api/auth/me", { cookie: secondCookie! })).status,
    401,
  );
  assert.equal(
    (
      await request("/api/auth/login", {
        method: "POST",
        body: { email: otherSeeker.email, password: TEST_PASSWORD },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await request("/api/auth/login", {
        method: "POST",
        body: { email: otherSeeker.email, password: "QaNewPass!987654" },
      })
    ).status,
    200,
  );
});

test("求职者上传 DOCX、招聘方导入 PDF，无效文件被拒绝", async () => {
  const beforeCandidates = await request("/api/recruiters/candidates", {
    cookie: recruiter.cookie,
  });
  const beforeCount = beforeCandidates.json?.data?.length ?? -1;
  assert.ok(beforeCount >= 0);

  const seekerUpload = await uploadResume(
    "seeker",
    seeker.cookie,
    "seeker_resume.docx",
  );
  assert.equal(seekerUpload.status, 201);
  assert.equal(seekerUpload.json?.ok, true);
  assert.equal(seekerUpload.json?.data?.fileType, "docx");
  seekerResumeId = seekerUpload.json?.resumeId ?? "";
  assert.match(seekerResumeId, /^[0-9a-f-]{36}$/i);

  const recruiterUpload = await uploadResume(
    "recruiter",
    recruiter.cookie,
    "recruiter_resume.pdf",
  );
  assert.equal(recruiterUpload.status, 201);
  assert.equal(recruiterUpload.json?.data?.fileType, "pdf");
  recruiterResumeId = recruiterUpload.json?.resumeId ?? "";
  jobId = "00000000-0000-4000-8000-000000000000";
  assert.match(recruiterResumeId, /^[0-9a-f-]{36}$/i);

  const invalid = await uploadResume(
    "recruiter",
    recruiter.cookie,
    "invalid.pdf",
  );
  assert.equal(invalid.status, 415);
  assert.equal(invalid.json?.error?.code, "INVALID_FILE_SIGNATURE");

  const afterCandidates = await request("/api/recruiters/candidates", {
    cookie: recruiter.cookie,
  });
  assert.equal(afterCandidates.json?.data?.length, beforeCount + 1);
});

test("文件下载与简历诊断历史受角色和账号归属保护", async () => {
  const ownSeekerFile = await request(
    `/api/job-seekers/resumes/${seekerResumeId}/file`,
    { cookie: seeker.cookie },
  );
  assert.equal(ownSeekerFile.status, 200);
  assert.equal(ownSeekerFile.bytes.subarray(0, 2).toString("ascii"), "PK");

  const ownRecruiterFile = await request(
    `/api/recruiters/resumes/${recruiterResumeId}/file`,
    { cookie: recruiter.cookie },
  );
  assert.equal(ownRecruiterFile.status, 200);
  assert.equal(
    ownRecruiterFile.bytes.subarray(0, 5).toString("ascii"),
    "%PDF-",
  );

  const otherSeekerFile = await request(
    `/api/job-seekers/resumes/${seekerResumeId}`,
    { cookie: otherSeeker.cookie },
  );
  assert.equal(otherSeekerFile.status, 404);
  const otherSeekerHistory = await request(
    `/api/job-seekers/resumes/${seekerResumeId}/deep-analyses`,
    { cookie: otherSeeker.cookie },
  );
  assert.equal(otherSeekerHistory.status, 404);

  const otherRecruiterFile = await request(
    `/api/recruiters/resumes/${recruiterResumeId}/file`,
    { cookie: otherRecruiter.cookie },
  );
  assert.equal(otherRecruiterFile.status, 404);

  const history = await request(
    `/api/job-seekers/resumes/${seekerResumeId}/deep-analyses`,
    { cookie: seeker.cookie },
  );
  assert.equal(history.status, 200);
  assert.deepEqual(history.json?.data, []);

  const foreignDiagnosis = await request(
    "/api/job-seekers/resume-deep-analysis",
    {
      method: "POST",
      cookie: otherSeeker.cookie,
      body: { resumeId: seekerResumeId },
    },
  );
  assert.equal(foreignDiagnosis.status, 404);
  assert.equal(foreignDiagnosis.json?.error?.code, "RESUME_NOT_FOUND");
});

test("注销账号要求正确密码，成功后清理数据与会话", async () => {
  const upload = await uploadResume(
    "seeker",
    deleteUser.cookie,
    "seeker_resume.docx",
  );
  assert.equal(upload.status, 201);

  const wrong = await request("/api/auth/account", {
    method: "DELETE",
    cookie: deleteUser.cookie,
    body: { password: "WrongPassword!123" },
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.json?.error?.code, "INVALID_CURRENT_PASSWORD");
  assert.equal(
    (await request("/api/auth/me", { cookie: deleteUser.cookie })).status,
    200,
  );

  const deleted = await request("/api/auth/account", {
    method: "DELETE",
    cookie: deleteUser.cookie,
    body: { password: deleteUser.password },
  });
  assert.equal(deleted.status, 200);
  assert.equal(
    (await request("/api/auth/me", { cookie: deleteUser.cookie })).status,
    401,
  );
  const oldLogin = await request("/api/auth/login", {
    method: "POST",
    body: { email: deleteUser.email, password: deleteUser.password },
  });
  assert.equal(oldLogin.status, 401);
});

test("测试运行标记与基础地址有效，且不依赖固定全局数据", () => {
  assert.ok(RUN_ID.length > 3);
  assert.match(BASE_URL!, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(testEmail("sample", "seeker").includes(RUN_ID), true);
});
