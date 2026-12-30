import assert from "node:assert/strict";
import test, { after } from "node:test";

import {
  cleanupTestUsers,
  registerTestUser,
  request,
  type TestUser,
} from "../helpers/api";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

const FIRST_JD =
  "我们正在招聘一名数据分析师，负责零售业务经营分析，使用 SQL 和 Python 完成数据清洗、指标体系建设与专题分析，并通过 Tableau 输出看板。要求本科及以上学历，2 年以上相关经验，具备跨团队沟通能力，能够独立完成从问题定义到结论汇报的完整分析工作。";

const UPDATED_JD =
  "我们正在招聘一名高级数据分析师，负责零售会员增长和经营分析，使用 SQL、Python 与 Tableau 搭建指标体系、完成同期群分析和经营复盘。要求本科及以上学历，3 年以上数据分析经验，能够独立推动跨团队项目并清晰汇报结论；有会员体系或 B 端业务分析经验者优先。";

test(
  "编辑岗位 JD 后生成新的分析版本、保留旧版本并正确扣点",
  { timeout: 300_000 },
  async () => {
    const recruiter = await registerTestUser("live-jd-edit", "recruiter");
    users.push(recruiter);

    const created = await request("/api/recruiters/jobs", {
      method: "POST",
      cookie: recruiter.cookie,
      body: {
        title: "数据分析师",
        company: "QA 招聘团队",
        department: "经营分析部",
        location: "上海",
        employmentType: "全职",
        salaryRange: "15K-25K",
        openings: 1,
        rawDescription: FIRST_JD,
      },
      timeoutMs: 240_000,
    });
    assert.equal(
      created.status,
      201,
      `创建岗位失败：${created.status} ${created.json?.error?.code ?? ""}`,
    );
    const jobId = created.json?.data?.id as string;
    assert.match(jobId, /^[0-9a-f-]{36}$/i);

    const edited = await request(`/api/recruiters/jobs/${jobId}`, {
      method: "PATCH",
      cookie: recruiter.cookie,
      body: {
        action: "edit",
        title: "高级数据分析师",
        company: "QA 招聘团队",
        department: "会员增长部",
        location: "杭州",
        employmentType: "全职",
        salaryRange: "20K-30K",
        openings: 2,
        rawDescription: UPDATED_JD,
      },
      timeoutMs: 240_000,
    });
    assert.equal(
      edited.status,
      200,
      `编辑岗位失败：${edited.status} ${edited.json?.error?.code ?? ""}`,
    );
    assert.equal(edited.json?.data?.title, "高级数据分析师");
    assert.equal(edited.json?.data?.department, "会员增长部");
    assert.equal(edited.json?.data?.openings, 2);
    assert.equal(edited.json?.data?.rawDescription, UPDATED_JD);
    assert.ok(edited.json?.data?.structuredProfile);

    const history = await request(`/api/recruiters/jobs/${jobId}/analyses?limit=10`, {
      cookie: recruiter.cookie,
    });
    assert.equal(history.status, 200);
    assert.ok(
      Array.isArray(history.json?.data) && history.json.data.length >= 2,
      "旧 JD 分析版本必须保留",
    );

    const wallet = await request("/api/account/commercial", {
      cookie: recruiter.cookie,
    });
    assert.equal(wallet.status, 200);
    assert.equal(wallet.json?.data?.balance, 36);
    assert.ok(
      wallet.json?.data?.recentTransactions?.some(
        (item: { type: string; featureCode: string | null }) =>
          item.type === "settle" && item.featureCode === "jd_reanalysis",
      ),
    );
  },
);
