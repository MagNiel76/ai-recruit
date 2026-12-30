if (typeof window !== "undefined") {
  throw new Error(
    "岗位数据访问模块不能在浏览器中运行。",
  );
}

import type { JdAnalysisData } from "@/lib/jd/types";
import type {
  RecruiterJdAnalysisRecord,
  RecruiterJobInput,
  RecruiterJobStatus,
  RecruiterJobSummary,
} from "@/lib/recruiters/types";
import { query, withTransaction } from "./db";

type JobRow = {
  id: string;
  title: string;
  company: string;
  department: string | null;
  location: string | null;
  employment_type: string | null;
  salary_range: string | null;
  openings: number;
  status: RecruiterJobStatus;
  raw_description: string;
  structured_profile: RecruiterJobSummary["structuredProfile"];
  analysis_model: string | null;
  match_count: number;
  average_match: number | null;
  created_at: Date;
  updated_at: Date;
};

function toIso(value: Date | string) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function mapJob(row: JobRow): RecruiterJobSummary {
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    department: row.department,
    location: row.location,
    employmentType: row.employment_type,
    salaryRange: row.salary_range,
    openings: row.openings,
    status: row.status,
    rawDescription: row.raw_description,
    structuredProfile: row.structured_profile,
    analysisModel: row.analysis_model,
    matchCount: Number(row.match_count ?? 0),
    averageMatch:
      row.average_match === null ? null : Number(row.average_match),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

const jobSelect = `
  SELECT
    j.id, j.title, j.company, j.department, j.location, j.employment_type,
    j.salary_range, j.openings, j.status, j.raw_description,
    j.structured_profile, j.created_at, j.updated_at,
    latest_analysis.model AS analysis_model,
    COALESCE(match_stats.match_count, 0)::int AS match_count,
    match_stats.average_match::float8 AS average_match
  FROM jobs j
  LEFT JOIN LATERAL (
    SELECT model
    FROM ai_analyses a
    WHERE a.job_id = j.id
      AND a.owner_id = j.owner_id
      AND a.kind = 'jd_analysis'
    ORDER BY a.created_at DESC
    LIMIT 1
  ) latest_analysis ON true
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS match_count, AVG(m.overall_score) AS average_match
    FROM match_records m
    WHERE m.job_id = j.id
      AND m.owner_id = j.owner_id
      AND m.kind = 'recruiter_candidate_job'
  ) match_stats ON true
`;

export async function listRecruiterJobs(
  ownerId: string,
  limit?: number,
  offset = 0,
): Promise<RecruiterJobSummary[]> {
  const params: unknown[] = [ownerId];
  let paginationSql = "";
  if (limit !== undefined) {
    params.push(
      Math.min(50, Math.max(1, Math.trunc(limit))),
      Math.max(0, Math.trunc(offset)),
    );
    paginationSql = "LIMIT $2 OFFSET $3";
  }
  const result = await query<JobRow>(
    `${jobSelect}
     WHERE j.owner_id = $1
     ORDER BY CASE WHEN j.status = 'open' THEN 0 ELSE 1 END, j.updated_at DESC
     ${paginationSql}`,
    params,
  );
  return result.rows.map(mapJob);
}

export async function countRecruiterJobs(ownerId: string) {
  const result = await query<{ count: number }>(
    "SELECT count(*)::int AS count FROM jobs WHERE owner_id = $1",
    [ownerId],
  );
  return result.rows[0]?.count ?? 0;
}

export async function getRecruiterJob(
  ownerId: string,
  jobId: string,
): Promise<RecruiterJobSummary | null> {
  const result = await query<JobRow>(
    `${jobSelect}
     WHERE j.id = $1 AND j.owner_id = $2
     LIMIT 1`,
    [jobId, ownerId],
  );
  const row = result.rows[0];
  return row ? mapJob(row) : null;
}

export async function createRecruiterJob({
  ownerId,
  input,
  analysisData,
}: {
  ownerId: string;
  input: RecruiterJobInput;
  analysisData: JdAnalysisData;
}): Promise<RecruiterJobSummary> {
  const jobId = await withTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO jobs (
         owner_id, title, company, department, location, employment_type,
         salary_range, openings, raw_description, structured_profile
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       RETURNING id`,
      [
        ownerId,
        input.title,
        input.company,
        input.department ?? null,
        input.location ?? null,
        input.employmentType ?? null,
        input.salaryRange ?? null,
        input.openings,
        input.rawDescription,
        JSON.stringify(analysisData.analysis),
      ],
    );
    const id = inserted.rows[0].id;
    await client.query(
      `INSERT INTO ai_analyses (
         owner_id, kind, job_id, model, prompt_tokens, completion_tokens,
         total_tokens, usage, result
       )
       VALUES ($1, 'jd_analysis', $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
      [
        ownerId,
        id,
        analysisData.meta.model,
        analysisData.meta.usage.promptTokens,
        analysisData.meta.usage.completionTokens,
        analysisData.meta.usage.totalTokens,
        JSON.stringify(analysisData.meta.usage),
        JSON.stringify(analysisData),
      ],
    );
    return id;
  });

  const job = await getRecruiterJob(ownerId, jobId);
  if (!job) throw new Error("Created job could not be read back");
  return job;
}

export async function saveJobReanalysis({
  ownerId,
  jobId,
  analysisData,
}: {
  ownerId: string;
  jobId: string;
  analysisData: JdAnalysisData;
}): Promise<RecruiterJobSummary | null> {
  const updated = await withTransaction(async (client) => {
    const result = await client.query<{ id: string }>(
      `UPDATE jobs
       SET structured_profile = $1::jsonb, updated_at = now()
       WHERE id = $2 AND owner_id = $3
       RETURNING id`,
      [JSON.stringify(analysisData.analysis), jobId, ownerId],
    );
    if (!result.rows[0]) return false;
    await client.query(
      `INSERT INTO ai_analyses (
         owner_id, kind, job_id, model, prompt_tokens, completion_tokens,
         total_tokens, usage, result
       )
       VALUES ($1, 'jd_analysis', $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
      [
        ownerId,
        jobId,
        analysisData.meta.model,
        analysisData.meta.usage.promptTokens,
        analysisData.meta.usage.completionTokens,
        analysisData.meta.usage.totalTokens,
        JSON.stringify(analysisData.meta.usage),
        JSON.stringify(analysisData),
      ],
    );
    return true;
  });
  if (!updated) return null;
  return getRecruiterJob(ownerId, jobId);
}

export async function updateRecruiterJobWithAnalysis({
  ownerId,
  jobId,
  input,
  analysisData,
}: {
  ownerId: string;
  jobId: string;
  input: RecruiterJobInput;
  analysisData: JdAnalysisData;
}): Promise<RecruiterJobSummary | null> {
  const updated = await withTransaction(async (client) => {
    const result = await client.query<{ id: string }>(
      `UPDATE jobs
       SET title = $1, company = $2, department = $3, location = $4,
           employment_type = $5, salary_range = $6, openings = $7,
           raw_description = $8, structured_profile = $9::jsonb,
           updated_at = now()
       WHERE id = $10 AND owner_id = $11
       RETURNING id`,
      [
        input.title,
        input.company,
        input.department ?? null,
        input.location ?? null,
        input.employmentType ?? null,
        input.salaryRange ?? null,
        input.openings,
        input.rawDescription,
        JSON.stringify(analysisData.analysis),
        jobId,
        ownerId,
      ],
    );
    if (!result.rows[0]) return false;
    await client.query(
      `INSERT INTO ai_analyses (
         owner_id, kind, job_id, model, prompt_tokens, completion_tokens,
         total_tokens, usage, result
       )
       VALUES ($1, 'jd_analysis', $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
      [
        ownerId,
        jobId,
        analysisData.meta.model,
        analysisData.meta.usage.promptTokens,
        analysisData.meta.usage.completionTokens,
        analysisData.meta.usage.totalTokens,
        JSON.stringify(analysisData.meta.usage),
        JSON.stringify(analysisData),
      ],
    );
    return true;
  });
  if (!updated) return null;
  return getRecruiterJob(ownerId, jobId);
}

export async function updateRecruiterJobStatus(
  ownerId: string,
  jobId: string,
  status: RecruiterJobStatus,
) {
  const result = await query(
    `UPDATE jobs SET status = $1, updated_at = now()
     WHERE id = $2 AND owner_id = $3`,
    [status, jobId, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteRecruiterJob(ownerId: string, jobId: string) {
  const result = await query(
    "DELETE FROM jobs WHERE id = $1 AND owner_id = $2",
    [jobId, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listJdAnalyses(
  ownerId: string,
  jobId: string,
  limit = 10,
): Promise<RecruiterJdAnalysisRecord[]> {
  const safeLimit = Math.min(30, Math.max(1, Math.trunc(limit)));
  const result = await query<{
    id: string;
    result: JdAnalysisData;
    created_at: Date;
  }>(
    `SELECT id, result, created_at
     FROM ai_analyses
     WHERE owner_id = $1
       AND job_id = $2
       AND kind = 'jd_analysis'
     ORDER BY created_at DESC
     LIMIT $3`,
    [ownerId, jobId, safeLimit],
  );
  return result.rows.map((row) => ({
    id: row.id,
    data: row.result,
    createdAt: toIso(row.created_at),
  }));
}
