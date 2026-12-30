import assert from "node:assert/strict";
import test, { after } from "node:test";

import pg from "pg";

import {
  TEST_DATABASE_URL,
  cleanupTestUsers,
  registerTestUser,
  uploadResume,
  type TestUser,
} from "../helpers/api";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

import { updateRecruiterJobWithAnalysis } from "@/lib/server/job-data";
import { query } from "@/lib/server/db";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

test("岗位编辑事务：更新 JD 并新增分析版本，旧版本和旧匹配记录保持不变", async () => {
  const recruiter = await registerTestUser("jobedit-recruiter", "recruiter");
  users.push(recruiter);
  const upload = await uploadResume(
    "recruiter",
    recruiter.cookie,
    "recruiter_resume.pdf",
  );
  assert.equal(upload.status, 201);
  const candidateId = upload.json?.candidateId as string;
  const resumeId = upload.json?.resumeId as string;

  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  let jobId = "";
  try {
    const insertedJob = await db.query<{ id: string }>(
      `INSERT INTO jobs (owner_id, title, company, raw_description, structured_profile, openings)
       VALUES ($1, '旧岗位名称', '测试公司', $2, '{"summary":"旧画像"}'::jsonb, 1)
       RETURNING id`,
      [recruiter.id, "旧岗位描述".repeat(30)],
    );
    jobId = insertedJob.rows[0].id;
    await db.query(
      `INSERT INTO ai_analyses (owner_id, kind, job_id, model, usage, result)
       VALUES ($1, 'jd_analysis', $2, 'test', '{}'::jsonb, '{"marker":"old-version"}'::jsonb)`,
      [recruiter.id, jobId],
    );
    await db.query(
      `INSERT INTO match_records (
         owner_id, kind, candidate_id, resume_id, job_id, overall_score,
         match_level, dimension_scores, analysis, model, usage
       )
       VALUES ($1, 'recruiter_candidate_job', $2, $3, $4, 77, 'moderate',
               '{}'::jsonb, '{"marker":"old-match"}'::jsonb, 'test', '{}'::jsonb)`,
      [recruiter.id, candidateId, resumeId, jobId],
    );
  } finally {
    await db.end();
  }

  const analysisData = {
    analysis: { summary: "新画像" },
    meta: {
      model: "test",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    },
  } as unknown as Parameters<typeof updateRecruiterJobWithAnalysis>[0]["analysisData"];

  const updated = await updateRecruiterJobWithAnalysis({
    ownerId: recruiter.id,
    jobId,
    input: {
      title: "新岗位名称",
      company: "测试公司",
      department: "增长部",
      location: "杭州",
      employmentType: "全职",
      salaryRange: "20K-30K",
      openings: 2,
      rawDescription: "新岗位描述".repeat(30),
    },
    analysisData,
  });
  assert.equal(updated?.title, "新岗位名称");
  assert.equal(updated?.openings, 2);
  assert.equal(updated?.rawDescription, "新岗位描述".repeat(30));
  assert.equal(updated?.matchCount, 1);
  assert.equal(updated?.averageMatch, 77);

  const analyses = await query<{ count: number; old_count: number }>(
    `SELECT count(*)::int AS count,
            count(*) FILTER (WHERE result->>'marker' = 'old-version')::int AS old_count
     FROM ai_analyses
     WHERE owner_id = $1 AND job_id = $2 AND kind = 'jd_analysis'`,
    [recruiter.id, jobId],
  );
  assert.equal(analyses.rows[0]?.count, 2);
  assert.equal(analyses.rows[0]?.old_count, 1);

  const match = await query<{ score: number; marker: string }>(
    `SELECT overall_score AS score, analysis->>'marker' AS marker
     FROM match_records
     WHERE owner_id = $1 AND job_id = $2`,
    [recruiter.id, jobId],
  );
  assert.equal(match.rows[0]?.score, 77);
  assert.equal(match.rows[0]?.marker, "old-match");
});
