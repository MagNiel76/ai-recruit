if (typeof window !== "undefined") {
  throw new Error(
    "仪表盘数据模块不能在浏览器中运行。",
  );
}

import { query } from "./db";

export async function getRecruiterOverview(ownerId: string) {
  const result = await query<{
    open_jobs: number;
    total_jobs: number;
    candidates: number;
    favorites: number;
    analyzed_candidates: number;
    matches: number;
    average_match: number | null;
  }>(
    `SELECT
       (SELECT count(*) FROM jobs WHERE owner_id = $1 AND status = 'open')::int AS open_jobs,
       (SELECT count(*) FROM jobs WHERE owner_id = $1)::int AS total_jobs,
       (SELECT count(*) FROM candidates WHERE owner_id = $1)::int AS candidates,
       (SELECT count(*) FROM candidates WHERE owner_id = $1 AND is_favorite)::int AS favorites,
       (
         SELECT count(*) FROM candidates c
         WHERE c.owner_id = $1
           AND EXISTS (
             SELECT 1 FROM ai_analyses a
             WHERE a.candidate_id = c.id
               AND a.owner_id = c.owner_id
               AND a.kind = 'resume_deep'
           )
       )::int AS analyzed_candidates,
       (
         SELECT count(*) FROM match_records
         WHERE owner_id = $1 AND kind = 'recruiter_candidate_job'
       )::int AS matches,
       (
         SELECT AVG(overall_score)::float8 FROM match_records
         WHERE owner_id = $1 AND kind = 'recruiter_candidate_job'
       ) AS average_match`,
    [ownerId],
  );
  const row = result.rows[0];
  return {
    openJobs: row.open_jobs,
    totalJobs: row.total_jobs,
    candidates: row.candidates,
    favorites: row.favorites,
    analyzedCandidates: row.analyzed_candidates,
    matches: row.matches,
    averageMatch:
      row.average_match === null ? null : Number(row.average_match),
  };
}

export async function getSeekerOverview(ownerId: string) {
  const result = await query<{
    resumes: number;
    matches: number;
    interviews: number;
    completed_interviews: number;
    latest_interview_score: number | null;
    deep_analyses: number;
    optimizations: number;
  }>(
    `SELECT
       (SELECT count(*) FROM resumes WHERE owner_id = $1)::int AS resumes,
       (
         SELECT count(*) FROM match_records
         WHERE owner_id = $1 AND kind = 'seeker_resume_target'
       )::int AS matches,
       (SELECT count(*) FROM interview_sessions WHERE owner_id = $1)::int AS interviews,
       (
         SELECT count(*) FROM interview_sessions
         WHERE owner_id = $1 AND status = 'completed'
       )::int AS completed_interviews,
       (
         SELECT overall_score FROM interview_sessions
         WHERE owner_id = $1 AND status = 'completed'
         ORDER BY updated_at DESC
         LIMIT 1
       ) AS latest_interview_score,
       (
         SELECT count(*) FROM ai_analyses
         WHERE owner_id = $1 AND kind = 'resume_deep'
       )::int AS deep_analyses,
       (
         SELECT count(*) FROM ai_analyses
         WHERE owner_id = $1 AND kind = 'resume_optimization'
       )::int AS optimizations`,
    [ownerId],
  );
  const row = result.rows[0];
  return {
    resumes: row.resumes,
    matches: row.matches,
    interviews: row.interviews,
    completedInterviews: row.completed_interviews,
    latestInterviewScore: row.latest_interview_score,
    deepAnalyses: row.deep_analyses,
    optimizations: row.optimizations,
  };
}
