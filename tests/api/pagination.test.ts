import assert from "node:assert/strict";
import test, { after } from "node:test";

import pg from "pg";

import {
  TEST_DATABASE_URL,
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

function analysisResult(createdAt: string) {
  return JSON.stringify({
    analysis: {
      profile: { summary: { assessment: "分页测试" } },
      strengths: [],
      risks: [],
      interviewQuestions: [],
    },
    meta: {
      model: "test",
      generatedAt: createdAt,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    },
  });
}

test("历史、匹配、面试和候选人分析 API 支持稳定分页且不重不漏", async () => {
  const [seeker, recruiter] = await Promise.all([
    registerTestUser("page-seeker", "seeker"),
    registerTestUser("page-recruiter", "recruiter"),
  ]);
  users.push(seeker, recruiter);

  const seekerUpload = await uploadResume(
    "seeker",
    seeker.cookie,
    "seeker_resume.docx",
  );
  assert.equal(seekerUpload.status, 201);
  const seekerResumeId = seekerUpload.json?.resumeId as string;
  const recruiterUpload = await uploadResume(
    "recruiter",
    recruiter.cookie,
    "recruiter_resume.pdf",
  );
  assert.equal(recruiterUpload.status, 201);
  const recruiterResumeId = recruiterUpload.json?.resumeId as string;
  const candidateId = recruiterUpload.json?.candidateId as string;
  assert.ok(seekerResumeId && recruiterResumeId && candidateId);

  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  let recruiterJobId = "";
  try {
    for (let index = 0; index < 25; index += 1) {
      const createdAt = new Date(Date.now() - index * 60_000).toISOString();
      await db.query(
        `INSERT INTO ai_analyses (owner_id, kind, resume_id, model, result, created_at)
         VALUES ($1, 'resume_optimization', $2, 'test', $3::jsonb, $4)`,
        [seeker.id, seekerResumeId, analysisResult(createdAt), createdAt],
      );
      await db.query(
        `INSERT INTO ai_analyses (owner_id, kind, resume_id, model, result, created_at)
         VALUES ($1, 'resume_deep', $2, 'test', $3::jsonb, $4)`,
        [seeker.id, seekerResumeId, analysisResult(createdAt), createdAt],
      );
      await db.query(
        `INSERT INTO ai_analyses (owner_id, kind, resume_id, candidate_id, model, result, created_at)
         VALUES ($1, 'resume_deep', $2, $3, 'test', $4::jsonb, $5)`,
        [
          recruiter.id,
          recruiterResumeId,
          candidateId,
          analysisResult(createdAt),
          createdAt,
        ],
      );
    }

    for (let index = 0; index < 8; index += 1) {
      const createdAt = new Date(Date.now() - index * 60_000).toISOString();
      await db.query(
        `INSERT INTO interview_sessions (
           owner_id, target_role, questions, answers, status, model, usage,
           created_at, updated_at
         )
         VALUES ($1, $2, '[]'::jsonb, '[]'::jsonb, 'completed', 'test',
                 '{}'::jsonb, $3, $3)`,
        [seeker.id, `分页面试岗位 ${index}`, createdAt],
      );
    }

    for (let index = 0; index < 15; index += 1) {
      const createdAt = new Date(Date.now() - index * 60_000).toISOString();
      await db.query(
        `INSERT INTO match_records (
           owner_id, kind, resume_id, target_title, target_description,
           overall_score, match_level, dimension_scores, analysis, model,
           usage, created_at
         )
         VALUES ($1, 'seeker_resume_target', $2, $3, $4, 70, 'moderate',
                 '{}'::jsonb, '{"summary":"分页测试"}'::jsonb, 'test',
                 '{}'::jsonb, $5)`,
        [
          seeker.id,
          seekerResumeId,
          `分页岗位 ${index}`,
          "岗位描述".repeat(20),
          createdAt,
        ],
      );
    }

    const insertedJob = await db.query<{ id: string }>(
      `INSERT INTO jobs (
         owner_id, title, company, raw_description, structured_profile
       )
       VALUES ($1, '分页测试岗位', '分页测试公司', $2, '{}'::jsonb)
       RETURNING id`,
      [recruiter.id, "岗位描述".repeat(60)],
    );
    recruiterJobId = insertedJob.rows[0].id;
    for (let index = 0; index < 10; index += 1) {
      const createdAt = new Date(Date.now() - index * 60_000).toISOString();
      await db.query(
        `INSERT INTO match_records (
           owner_id, kind, candidate_id, resume_id, job_id,
           overall_score, match_level, dimension_scores, analysis, model,
           usage, created_at
         )
         VALUES ($1, 'recruiter_candidate_job', $2, $3, $4, 70, 'moderate',
                 '{}'::jsonb, '{"summary":"分页测试"}'::jsonb, 'test',
                 '{}'::jsonb, $5)`,
        [recruiter.id, candidateId, recruiterResumeId, recruiterJobId, createdAt],
      );
    }
  } finally {
    await db.end();
  }
  assert.ok(recruiterJobId);

  const optimizerFirst = await request(
    `/api/job-seekers/resume-optimizer?resumeId=${seekerResumeId}&limit=20&offset=0`,
    { cookie: seeker.cookie },
  );
  const optimizerNext = await request(
    `/api/job-seekers/resume-optimizer?resumeId=${seekerResumeId}&limit=20&offset=20`,
    { cookie: seeker.cookie },
  );
  assert.equal(optimizerFirst.status, 200);
  assert.equal(optimizerFirst.json?.history?.length, 20);
  assert.equal(optimizerNext.json?.history?.length, 5);
  const optimizerIds = new Set([
    ...optimizerFirst.json.history.map((item: { id: string }) => item.id),
    ...optimizerNext.json.history.map((item: { id: string }) => item.id),
  ]);
  assert.equal(optimizerIds.size, 25);

  const seekerHistoryFirst = await request(
    `/api/job-seekers/resumes/${seekerResumeId}/deep-analyses?limit=20&offset=0`,
    { cookie: seeker.cookie },
  );
  const seekerHistoryNext = await request(
    `/api/job-seekers/resumes/${seekerResumeId}/deep-analyses?limit=20&offset=20`,
    { cookie: seeker.cookie },
  );
  assert.equal(seekerHistoryFirst.json?.data?.length, 20);
  assert.equal(seekerHistoryNext.json?.data?.length, 5);
  assert.equal(
    new Set([
      ...seekerHistoryFirst.json.data.map((item: { id: string }) => item.id),
      ...seekerHistoryNext.json.data.map((item: { id: string }) => item.id),
    ]).size,
    25,
  );

  const seekerMatchesFirst = await request(
    "/api/job-seekers/matches?limit=10&offset=0",
    { cookie: seeker.cookie },
  );
  const seekerMatchesNext = await request(
    "/api/job-seekers/matches?limit=10&offset=10",
    { cookie: seeker.cookie },
  );
  assert.equal(seekerMatchesFirst.json?.data?.length, 10);
  assert.equal(seekerMatchesNext.json?.data?.length, 5);
  assert.equal(
    new Set([
      ...seekerMatchesFirst.json.data.map((item: { id: string }) => item.id),
      ...seekerMatchesNext.json.data.map((item: { id: string }) => item.id),
    ]).size,
    15,
  );

  const interviewsFirst = await request(
    "/api/job-seekers/interviews?limit=6&offset=0",
    { cookie: seeker.cookie },
  );
  const interviewsNext = await request(
    "/api/job-seekers/interviews?limit=6&offset=6",
    { cookie: seeker.cookie },
  );
  assert.equal(interviewsFirst.json?.data?.length, 6);
  assert.equal(interviewsNext.json?.data?.length, 2);

  const recruiterMatchesFirst = await request(
    "/api/recruiters/matches?limit=8&offset=0",
    { cookie: recruiter.cookie },
  );
  const recruiterMatchesNext = await request(
    "/api/recruiters/matches?limit=8&offset=8",
    { cookie: recruiter.cookie },
  );
  assert.equal(recruiterMatchesFirst.json?.data?.length, 8);
  assert.equal(recruiterMatchesNext.json?.data?.length, 2);

  const recruiterHistoryFirst = await request(
    `/api/recruiters/candidates/${candidateId}/analyses?limit=20&offset=0`,
    { cookie: recruiter.cookie },
  );
  const recruiterHistoryNext = await request(
    `/api/recruiters/candidates/${candidateId}/analyses?limit=20&offset=20`,
    { cookie: recruiter.cookie },
  );
  assert.equal(recruiterHistoryFirst.json?.data?.length, 20);
  assert.equal(recruiterHistoryNext.json?.data?.length, 5);
});
