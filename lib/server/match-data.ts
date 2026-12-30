if (typeof window !== "undefined") {
  throw new Error(
    "匹配记录数据访问模块不能在浏览器中运行。",
  );
}

import type { MatchAnalysis, MatchScoring } from "@/lib/matching/types";
import type { RecruiterMatchRecord } from "@/lib/recruiters/types";
import type { ResumeAiUsage } from "@/lib/resume-ai/types";
import { query, withTransaction } from "./db";

type MatchRow = {
  id: string;
  candidate_id: string;
  candidate_name: string;
  job_id: string;
  job_title: string;
  overall_score: number;
  match_level: RecruiterMatchRecord["matchLevel"];
  dimension_scores: MatchScoring;
  analysis: MatchAnalysis;
  model: string;
  usage: ResumeAiUsage;
  created_at: Date;
};

function toIso(value: Date | string) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function mapMatch(row: MatchRow): RecruiterMatchRecord {
  return {
    id: row.id,
    candidateId: row.candidate_id,
    candidateName: row.candidate_name,
    jobId: row.job_id,
    jobTitle: row.job_title,
    overallScore: row.overall_score,
    matchLevel: row.match_level,
    analysis: row.analysis,
    scoring: row.dimension_scores,
    model: row.model,
    usage: row.usage,
    createdAt: toIso(row.created_at),
  };
}

const matchSelect = `
  SELECT
    m.id, m.candidate_id, c.name AS candidate_name,
    m.job_id, j.title AS job_title,
    m.overall_score, m.match_level, m.dimension_scores, m.analysis,
    m.model, m.usage, m.created_at
  FROM match_records m
  JOIN candidates c ON c.id = m.candidate_id AND c.owner_id = m.owner_id
  JOIN jobs j ON j.id = m.job_id AND j.owner_id = m.owner_id
`;

export async function getRecruiterMatch(
  ownerId: string,
  matchId: string,
): Promise<RecruiterMatchRecord | null> {
  const result = await query<MatchRow>(
    `${matchSelect}
     WHERE m.id = $1
       AND m.owner_id = $2
       AND m.kind = 'recruiter_candidate_job'
     LIMIT 1`,
    [matchId, ownerId],
  );
  const row = result.rows[0];
  return row ? mapMatch(row) : null;
}

export async function listRecruiterMatches(
  ownerId: string,
  limit = 12,
  offset = 0,
): Promise<RecruiterMatchRecord[]> {
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  const safeOffset = Math.max(0, Math.trunc(offset));
  const result = await query<MatchRow>(
    `${matchSelect}
     WHERE m.owner_id = $1
       AND m.kind = 'recruiter_candidate_job'
     ORDER BY m.created_at DESC
       LIMIT $2 OFFSET $3`,
    [ownerId, safeLimit, safeOffset],
  );
  return result.rows.map(mapMatch);
}

export async function createRecruiterMatch({
  ownerId,
  candidateId,
  resumeId,
  jobId,
  evaluation,
}: {
  ownerId: string;
  candidateId: string;
  resumeId: string;
  jobId: string;
  evaluation: {
    analysis: MatchAnalysis;
    scoring: MatchScoring;
    meta: {
      model: string;
      generatedAt: string;
      usage: ResumeAiUsage;
    };
  };
}): Promise<RecruiterMatchRecord> {
  const id = await withTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO match_records (
         owner_id, kind, candidate_id, resume_id, job_id,
         overall_score, match_level, dimension_scores, analysis, model, usage
       )
       VALUES (
         $1, 'recruiter_candidate_job', $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb,
         $9, $10::jsonb
       )
       RETURNING id`,
      [
        ownerId,
        candidateId,
        resumeId,
        jobId,
        evaluation.scoring.overallScore,
        evaluation.scoring.matchLevel,
        JSON.stringify(evaluation.scoring),
        JSON.stringify(evaluation.analysis),
        evaluation.meta.model,
        JSON.stringify(evaluation.meta.usage),
      ],
    );
    await client.query(
      "UPDATE candidates SET updated_at = now() WHERE id = $1 AND owner_id = $2",
      [candidateId, ownerId],
    );
    return inserted.rows[0].id;
  });

  const record = await getRecruiterMatch(ownerId, id);
  if (!record) throw new Error("Created match record could not be read back");
  return record;
}

export async function deleteRecruiterMatch(ownerId: string, matchId: string) {
  const result = await query(
    `DELETE FROM match_records
     WHERE id = $1
       AND owner_id = $2
       AND kind = 'recruiter_candidate_job'`,
    [matchId, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}
