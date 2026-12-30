import assert from "node:assert/strict";
import test, { after } from "node:test";

import {
  cleanupTestUsers,
  registerTestUser,
  request,
  uploadResume,
  type TestUser,
} from "../helpers/api";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

test(
  "真实 DeepSeek 简历诊断：严格校验、持久化历史、单条删除",
  { timeout: 180_000 },
  async () => {
    const seeker = await registerTestUser("live-diagnosis", "seeker");
    users.push(seeker);

    const upload = await uploadResume(
      "seeker",
      seeker.cookie,
      "seeker_resume.docx",
    );
    assert.equal(upload.status, 201);
    const resumeId = upload.json?.resumeId as string;
    assert.match(resumeId, /^[0-9a-f-]{36}$/i);

    const diagnosis = await request(
      "/api/job-seekers/resume-deep-analysis",
      {
        method: "POST",
        cookie: seeker.cookie,
        body: { resumeId },
        timeoutMs: 180_000,
      },
    );
    assert.equal(
      diagnosis.status,
      200,
      `真实诊断未通过：${diagnosis.status} ${diagnosis.json?.error?.code ?? diagnosis.text.slice(0, 200)}`,
    );
    assert.equal(diagnosis.json?.ok, true);
    assert.match(diagnosis.json?.recordId ?? "", /^[0-9a-f-]{36}$/i);

    const data = diagnosis.json?.data;
    assert.equal(typeof data?.analysis?.profile?.summary?.assessment, "string");
    assert.ok(data.analysis.profile.summary.assessment.length > 0);
    assert.ok(Array.isArray(data.analysis.risks));
    assert.ok(Array.isArray(data.analysis.interviewQuestions));
    assert.ok(data.analysis.interviewQuestions.length > 0);
    assert.equal(typeof data?.meta?.model, "string");
    assert.equal(typeof data?.meta?.usage?.totalTokens, "number");

    console.log(
      `[live-ai] diagnosis record=${diagnosis.json.recordId} model=${data.meta.model} totalTokens=${data.meta.usage.totalTokens}`,
    );

    const history = await request(
      `/api/job-seekers/resumes/${resumeId}/deep-analyses`,
      { cookie: seeker.cookie },
    );
    assert.equal(history.status, 200);
    assert.equal(history.json?.data?.[0]?.id, diagnosis.json.recordId);
    assert.equal(
      history.json?.data?.[0]?.data?.analysis?.profile?.summary?.assessment,
      data.analysis.profile.summary.assessment,
    );

    const usage = await request("/api/account/ai-usage?days=7", {
      cookie: seeker.cookie,
    });
    assert.equal(usage.status, 200);
    assert.ok(usage.json?.data?.totals?.calls >= 1);
    assert.ok(usage.json?.data?.totals?.totalTokens >= data.meta.usage.totalTokens);
    const usageEvent = usage.json?.data?.recentEvents?.find(
      (event: { feature?: string; status?: string }) =>
        event.feature === "seeker_resume_diagnosis" && event.status === "success",
    );
    assert.ok(usageEvent, "真实诊断必须写入可查询的 AI 用量事件");
    assert.ok(Number(usageEvent.estimatedCostCny) >= 0);
    assert.equal(usageEvent.model, data.meta.model);

    const wallet = await request("/api/account/commercial", {
      cookie: seeker.cookie,
    });
    assert.equal(wallet.status, 200);
    assert.equal(wallet.json?.data?.balance, 36);
    assert.ok(
      wallet.json?.data?.recentTransactions?.some(
        (item: { type: string; featureCode: string | null }) =>
          item.type === "settle" &&
          item.featureCode === "seeker_resume_diagnosis",
      ),
    );

    const deleted = await request(
      `/api/job-seekers/resumes/${resumeId}/deep-analyses/${diagnosis.json.recordId}`,
      { method: "DELETE", cookie: seeker.cookie },
    );
    assert.equal(deleted.status, 200);
    const empty = await request(
      `/api/job-seekers/resumes/${resumeId}/deep-analyses`,
      { cookie: seeker.cookie },
    );
    assert.deepEqual(empty.json?.data, []);
    const usageAfterDelete = await request("/api/account/ai-usage?days=7", {
      cookie: seeker.cookie,
    });
    assert.ok(
      usageAfterDelete.json?.data?.totals?.calls >= 1,
      "删除业务结果不应抹掉成本观测记录",
    );
  },
);
