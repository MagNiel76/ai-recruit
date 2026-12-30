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

const TARGET_DESCRIPTION = [
  "负责零售业务的会员增长与经营分析，搭建指标体系，使用 SQL、Python、Tableau 支持业务复盘。",
  "要求 3 年以上数据分析经验，能够独立完成专题分析、数据清洗和结论汇报，具备跨团队沟通能力。",
].join("");

const ANSWERS = [
  "我会先和业务负责人确认要解决的决策问题、指标口径与预期影响，再梳理数据源和表结构，明确基线、观察周期和验收标准，避免一开始就陷入无目标的数据处理。",
  "在会员复购分析中，我先用 SQL 清洗订单和会员数据，再用 Python 做同期群与复购间隔分析，并通过 Tableau 看板展示分渠道差异，最终给出按会员生命周期分层的运营建议。",
  "遇到口径不一致时，我会先列出各团队现有定义和数据来源，对照业务规则逐项核对，再推动数据、市场和运营共同确认唯一口径，并把定义写入指标字典和看板说明。",
  "我曾用活动前后对比和分层分析评估促销效果，同时检查样本量、季节性和渠道差异，避免把相关性当作因果，最终输出的建议会说明假设、限制和可继续验证的实验方案。",
  "我希望继续深耕经营分析，把业务问题和数据模型结合得更紧，同时提升项目推进和跨团队沟通能力，在更高层级的分析项目里承担从问题定义到落地评估的完整责任。",
];

test(
  "九类真实 AI 功能全链路写入遥测：JD、匹配、优化、面试与招聘方分析",
  { timeout: 480_000 },
  async () => {
    const [recruiter, seeker] = await Promise.all([
      registerTestUser("live-e2e-recruiter", "recruiter"),
      registerTestUser("live-e2e-seeker", "seeker"),
    ]);
    users.push(recruiter, seeker);

    const recruiterUpload = await uploadResume(
      "recruiter",
      recruiter.cookie,
      "recruiter_resume.pdf",
    );
    assert.equal(recruiterUpload.status, 201);
    const candidateId = recruiterUpload.json?.candidateId;
    assert.match(candidateId, /^[0-9a-f-]{36}$/i);

    const seekerUpload = await uploadResume(
      "seeker",
      seeker.cookie,
      "seeker_resume.docx",
    );
    assert.equal(seekerUpload.status, 201);
    const seekerResumeId = seekerUpload.json?.resumeId;
    assert.match(seekerResumeId, /^[0-9a-f-]{36}$/i);

    const deep = await request("/api/recruiters/resume-deep-analysis", {
      method: "POST",
      cookie: recruiter.cookie,
      body: { candidateId },
      timeoutMs: 240_000,
    });
    assert.equal(deep.status, 200, `recruiter deep: ${deep.status}`);
    assert.match(deep.json?.recordId ?? "", /^[0-9a-f-]{36}$/i);
    console.log(`[live-ai] recruiter_resume_analysis ok totalTokens=${deep.json?.data?.meta?.usage?.totalTokens}`);

    const jobDescription =
      "我们正在寻找一名高级用户研究专员，负责 B 端产品的用户研究与体验优化。岗位职责包括规划并执行用户访谈、可用性测试和问卷调研，输出用户画像、用户旅程及可执行产品建议，与产品、设计、研发协作推动落地，建立体验指标与调研资料库并持续跟踪核心流程改版效果。任职要求本科及以上学历，3 年以上用户研究或产品体验经验，能独立完成访谈提纲、可用性测试和调研报告，具备跨团队协作能力，有 B 端 SaaS 专业经验者和 Figma 使用经验者优先。";
    const job = await request("/api/recruiters/jobs", {
      method: "POST",
      cookie: recruiter.cookie,
      body: {
        title: "高级用户研究专员",
        company: "QA 招聘团队",
        department: "产品体验部",
        location: "杭州",
        employmentType: "全职",
        salaryRange: "18K-28K",
        openings: 1,
        rawDescription: jobDescription,
      },
      timeoutMs: 240_000,
    });
    assert.equal(job.status, 201, `jd analysis: ${job.status}`);
    const jobId = job.json?.data?.id;
    assert.match(jobId, /^[0-9a-f-]{36}$/i);
    console.log(`[live-ai] jd_analysis ok totalTokens=${job.json?.data?.structuredProfile ? "saved" : "missing"}`);

    const reanalysis = await request(
      `/api/recruiters/jobs/${jobId}/analyze`,
      { method: "POST", cookie: recruiter.cookie, timeoutMs: 240_000 },
    );
    assert.equal(reanalysis.status, 200, `jd reanalysis: ${reanalysis.status}`);

    const recruiterMatch = await request("/api/recruiters/matches", {
      method: "POST",
      cookie: recruiter.cookie,
      body: { candidateId, jobId },
      timeoutMs: 240_000,
    });
    assert.equal(recruiterMatch.status, 201, `recruiter match: ${recruiterMatch.status}`);
    assert.equal(
      recruiterMatch.json?.data?.scoring?.rulesVersion,
      "weighted-evidence-v1",
    );

    const optimization = await request("/api/job-seekers/resume-optimizer", {
      method: "POST",
      cookie: seeker.cookie,
      body: {
        resumeId: seekerResumeId,
        targetRole: "高级数据分析师",
        targetDescription: TARGET_DESCRIPTION,
      },
      timeoutMs: 240_000,
    });
    assert.equal(optimization.status, 201, `optimization: ${optimization.status}`);
    assert.match(optimization.json?.recordId ?? "", /^[0-9a-f-]{36}$/i);

    const seekerMatch = await request("/api/job-seekers/matches", {
      method: "POST",
      cookie: seeker.cookie,
      body: {
        resumeId: seekerResumeId,
        targetTitle: "高级数据分析师",
        targetDescription: TARGET_DESCRIPTION,
      },
      timeoutMs: 240_000,
    });
    assert.equal(seekerMatch.status, 201, `seeker match: ${seekerMatch.status}`);
    assert.equal(
      seekerMatch.json?.data?.scoring?.rulesVersion,
      "weighted-evidence-v1",
    );

    const interview = await request("/api/job-seekers/interviews", {
      method: "POST",
      cookie: seeker.cookie,
      body: {
        targetRole: "高级数据分析师",
        resumeId: seekerResumeId,
        jobDescription: TARGET_DESCRIPTION,
      },
      timeoutMs: 240_000,
    });
    assert.equal(interview.status, 201, `interview questions: ${interview.status}`);
    const sessionId = interview.json?.data?.id;
    assert.equal(interview.json?.data?.questions?.length, 5);

    for (let index = 0; index < ANSWERS.length; index += 1) {
      const answer = await request(
        `/api/job-seekers/interviews/${sessionId}/answers`,
        {
          method: "POST",
          cookie: seeker.cookie,
          body: { answer: ANSWERS[index] },
          timeoutMs: 240_000,
        },
      );
      assert.equal(answer.status, 200, `interview answer ${index + 1}: ${answer.status}`);
      assert.equal(answer.json?.data?.session?.answers?.length, index + 1);
    }

    const summary = await request(
      `/api/job-seekers/interviews/${sessionId}/summary`,
      { method: "POST", cookie: seeker.cookie, timeoutMs: 240_000 },
    );
    assert.equal(summary.status, 200, `interview summary: ${summary.status}`);
    assert.equal(summary.json?.data?.status, "completed");

    const [recruiterUsage, seekerUsage] = await Promise.all([
      request("/api/account/ai-usage?days=7", { cookie: recruiter.cookie }),
      request("/api/account/ai-usage?days=7", { cookie: seeker.cookie }),
    ]);
    assert.equal(recruiterUsage.status, 200);
    assert.equal(seekerUsage.status, 200);
    assert.equal(recruiterUsage.json?.data?.totals?.calls, 4);
    assert.equal(seekerUsage.json?.data?.totals?.calls, 9);
    assert.equal(recruiterUsage.json?.data?.totals?.successfulCalls, 4);
    assert.equal(seekerUsage.json?.data?.totals?.successfulCalls, 9);
    const features = new Set(
      [...recruiterUsage.json.data.byFeature, ...seekerUsage.json.data.byFeature].map(
        (row: { feature: string }) => row.feature,
      ),
    );
    for (const feature of [
      "recruiter_resume_analysis",
      "jd_analysis",
      "jd_reanalysis",
      "recruiter_match",
      "resume_optimization",
      "seeker_match",
      "interview_questions",
      "interview_answer",
      "interview_summary",
    ]) {
      assert.ok(features.has(feature), `缺少 AI 用量功能分类：${feature}`);
    }
    assert.ok(recruiterUsage.json?.data?.totals?.estimatedCostCny > 0);
    assert.ok(seekerUsage.json?.data?.totals?.estimatedCostCny > 0);

    const [recruiterWallet, seekerWallet] = await Promise.all([
      request("/api/account/commercial", { cookie: recruiter.cookie }),
      request("/api/account/commercial", { cookie: seeker.cookie }),
    ]);
    assert.equal(recruiterWallet.status, 200);
    assert.equal(seekerWallet.status, 200);
    assert.equal(recruiterWallet.json?.data?.plan?.code, "beta_trial");
    // 招聘方：深析 4 + JD 2 + 重分析 2 + 匹配 3 = 11 点；求职者：优化 3 + 匹配 4 + 出题 2 + 5 题反馈 5 + 总结 2 = 16 点。
    assert.equal(recruiterWallet.json?.data?.balance, 29);
    assert.equal(seekerWallet.json?.data?.balance, 24);
    assert.ok(
      recruiterWallet.json?.data?.recentTransactions?.some(
        (item: { type: string }) => item.type === "settle",
      ),
    );
    assert.ok(
      seekerWallet.json?.data?.recentTransactions?.some(
        (item: { type: string }) => item.type === "settle",
      ),
    );

    console.log(
      `[live-ai] full chain ok recruiterTokens=${recruiterUsage.json.data.totals.totalTokens} seekerTokens=${seekerUsage.json.data.totals.totalTokens} recruiterCost=${recruiterUsage.json.data.totals.estimatedCostCny} seekerCost=${seekerUsage.json.data.totals.estimatedCostCny} recruiterPointsLeft=${recruiterWallet.json.data.balance} seekerPointsLeft=${seekerWallet.json.data.balance}`,
    );
  },
);
