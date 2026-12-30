if (typeof window !== "undefined") {
  throw new Error(
    "求职者数据访问模块不能在浏览器中运行。",
  );
}

import type {
  MatchAnalysis,
  MatchScoring,
} from "@/lib/matching/types";
import type {
  ResumeAiAnalysisData,
  ResumeAiUsage,
} from "@/lib/resume-ai/types";
import type { ParsedResumeData } from "@/lib/resume-parser/types";
import type { ResumeOptimizationData } from "@/lib/seeker-ai/types";
import type {
  SeekerDeepAnalysisRecord,
  SeekerMatchRecord,
  SeekerOptimizationRecord,
  SeekerResumeDetail,
  SeekerResumeSummary,
} from "@/lib/seeker/types";
import { query, withTransaction } from "./db";

type ResumeRow = {
  id: string;
  title: string;
  file_name: string;
  file_type: "pdf" | "docx";
  file_size: number;
  character_count: number;
  created_at: Date;
  extracted_text: string;
  parsed_data: ParsedResumeData;
};

function toIso(value: Date | string) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function summarizeResume(row: ResumeRow): SeekerResumeSummary {
  const parsed = row.parsed_data;
  return {
    id: row.id,
    title: row.title,
    fileName: row.file_name,
    fileType: row.file_type,
    fileSize: row.file_size,
    characterCount: row.character_count,
    createdAt: toIso(row.created_at),
    name: parsed.structured.basicInfo.name ?? row.file_name.replace(/\.[^.]+$/, ""),
    headline:
      parsed.structured.workExperience.find((item) => item.role)?.role ??
      null,
    skills: parsed.structured.skills,
    yearsLabel: parsed.structured.yearsOfExperience.label,
  };
}

export async function importSeekerResume({
  ownerId,
  parsed,
  buffer,
  mimeType,
}: {
  ownerId: string;
  parsed: ParsedResumeData;
  buffer: Buffer;
  mimeType: string;
}) {
  const result = await query<{ id: string }>(
    `INSERT INTO resumes (
       owner_id, title, file_name, file_type, mime_type, file_size,
       file_bytes, extracted_text, character_count, parsed_data
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
     RETURNING id`,
    [
      ownerId,
      parsed.fileName,
      parsed.fileName,
      parsed.fileType,
      mimeType || "application/octet-stream",
      parsed.fileSize,
      buffer,
      parsed.extractedText,
      parsed.characterCount,
      JSON.stringify(parsed),
    ],
  );
  return result.rows[0].id;
}

export async function listSeekerResumes(
  ownerId: string,
  limit?: number,
  offset = 0,
): Promise<SeekerResumeSummary[]> {
  const params: unknown[] = [ownerId];
  let paginationSql = "";
  if (limit !== undefined) {
    params.push(
      Math.min(50, Math.max(1, Math.trunc(limit))),
      Math.max(0, Math.trunc(offset)),
    );
    paginationSql = "LIMIT $2 OFFSET $3";
  }
  const result = await query<ResumeRow>(
    `SELECT id, title, file_name, file_type, file_size, character_count,
            created_at, extracted_text, parsed_data
     FROM resumes
     WHERE owner_id = $1
     ORDER BY created_at DESC
     ${paginationSql}`,
    params,
  );
  return result.rows.map(summarizeResume);
}

export async function countSeekerResumes(ownerId: string) {
  const result = await query<{ count: number }>(
    "SELECT count(*)::int AS count FROM resumes WHERE owner_id = $1",
    [ownerId],
  );
  return result.rows[0]?.count ?? 0;
}

export async function getSeekerResume(
  ownerId: string,
  resumeId: string,
): Promise<SeekerResumeDetail | null> {
  const result = await query<ResumeRow>(
    `SELECT id, title, file_name, file_type, file_size, character_count,
            created_at, extracted_text, parsed_data
     FROM resumes
     WHERE id = $1 AND owner_id = $2
     LIMIT 1`,
    [resumeId, ownerId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    ...summarizeResume(row),
    parsed: row.parsed_data,
  };
}

export async function getSeekerResumeForAi(
  ownerId: string,
  resumeId: string,
) {
  const result = await query<{
    id: string;
    title: string;
    extracted_text: string;
    parsed_data: ParsedResumeData;
    file_name: string;
  }>(
    `SELECT id, title, extracted_text, parsed_data, file_name
     FROM resumes
     WHERE id = $1 AND owner_id = $2
     LIMIT 1`,
    [resumeId, ownerId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    resumeId: row.id,
    title: row.title,
    fileName: row.file_name,
    extractedText: row.extracted_text,
    parsed: row.parsed_data,
  };
}

export async function deleteSeekerResume(ownerId: string, resumeId: string) {
  const result = await query(
    "DELETE FROM resumes WHERE id = $1 AND owner_id = $2",
    [resumeId, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function saveResumeOptimization({
  ownerId,
  resumeId,
  data,
}: {
  ownerId: string;
  resumeId: string;
  data: ResumeOptimizationData;
}) {
  const result = await query<{ id: string }>(
    `INSERT INTO ai_analyses (
       owner_id, kind, resume_id, model, prompt_tokens, completion_tokens,
       total_tokens, usage, result
     )
     VALUES ($1, 'resume_optimization', $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
     RETURNING id`,
    [
      ownerId,
      resumeId,
      data.meta.model,
      data.meta.usage.promptTokens,
      data.meta.usage.completionTokens,
      data.meta.usage.totalTokens,
      JSON.stringify(data.meta.usage),
      JSON.stringify(data),
    ],
  );
  return result.rows[0].id;
}

export async function getLatestResumeOptimization(
  ownerId: string,
  resumeId: string,
): Promise<SeekerOptimizationRecord | null> {
  const result = await query<{
    id: string;
    resume_id: string;
    result: ResumeOptimizationData;
    created_at: Date;
  }>(
    `SELECT id, resume_id, result, created_at
     FROM ai_analyses
     WHERE owner_id = $1
       AND resume_id = $2
       AND kind = 'resume_optimization'
     ORDER BY created_at DESC
     LIMIT 1`,
    [ownerId, resumeId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    resumeId: row.resume_id,
    data: row.result,
    createdAt: toIso(row.created_at),
  };
}

export async function listResumeOptimizations(
  ownerId: string,
  resumeId: string,
  limit = 20,
  offset = 0,
): Promise<SeekerOptimizationRecord[]> {
  const safeLimit = Math.min(30, Math.max(1, Math.trunc(limit)));
  const safeOffset = Math.max(0, Math.trunc(offset));
  const result = await query<{
    id: string;
    resume_id: string;
    result: SeekerOptimizationRecord["data"];
    created_at: Date;
  }>(
    `SELECT id, resume_id, result, created_at
     FROM ai_analyses
     WHERE owner_id = $1
       AND resume_id = $2
       AND kind = 'resume_optimization'
     ORDER BY created_at DESC
       LIMIT $3 OFFSET $4`,
    [ownerId, resumeId, safeLimit, safeOffset],
  );
  return result.rows.map((row) => ({
    id: row.id,
    resumeId: row.resume_id,
    data: row.result,
    createdAt: toIso(row.created_at),
  }));
}

export async function deleteResumeOptimization(
  ownerId: string,
  analysisId: string,
) {
  const result = await query(
    `DELETE FROM ai_analyses
     WHERE id = $1
       AND owner_id = $2
       AND kind = 'resume_optimization'`,
    [analysisId, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}

type SeekerMatchRow = {
  id: string;
  resume_id: string;
  resume_name: string;
  target_title: string;
  target_description: string;
  overall_score: number;
  match_level: SeekerMatchRecord["matchLevel"];
  dimension_scores: MatchScoring;
  analysis: MatchAnalysis;
  model: string;
  usage: ResumeAiUsage;
  created_at: Date;
};

function mapSeekerMatch(row: SeekerMatchRow): SeekerMatchRecord {
  return {
    id: row.id,
    resumeId: row.resume_id,
    resumeName: row.resume_name,
    targetTitle: row.target_title,
    targetDescription: row.target_description,
    overallScore: row.overall_score,
    matchLevel: row.match_level,
    analysis: row.analysis,
    scoring: row.dimension_scores,
    model: row.model,
    usage: row.usage,
    createdAt: toIso(row.created_at),
  };
}

export async function getSeekerMatch(
  ownerId: string,
  matchId: string,
): Promise<SeekerMatchRecord | null> {
  const result = await query<SeekerMatchRow>(
    `SELECT m.id, m.resume_id,
            COALESCE(r.parsed_data #>> '{structured,basicInfo,name}', r.title) AS resume_name,
            m.target_title, m.target_description, m.overall_score,
            m.match_level, m.dimension_scores, m.analysis, m.model,
            m.usage, m.created_at
     FROM match_records m
     JOIN resumes r ON r.id = m.resume_id AND r.owner_id = m.owner_id
     WHERE m.id = $1
       AND m.owner_id = $2
       AND m.kind = 'seeker_resume_target'
     LIMIT 1`,
    [matchId, ownerId],
  );
  const row = result.rows[0];
  return row ? mapSeekerMatch(row) : null;
}

export async function listSeekerMatches(
  ownerId: string,
  limit = 10,
  offset = 0,
): Promise<SeekerMatchRecord[]> {
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  const safeOffset = Math.max(0, Math.trunc(offset));
  const result = await query<SeekerMatchRow>(
    `SELECT m.id, m.resume_id,
            COALESCE(r.parsed_data #>> '{structured,basicInfo,name}', r.title) AS resume_name,
            m.target_title, m.target_description, m.overall_score,
            m.match_level, m.dimension_scores, m.analysis, m.model,
            m.usage, m.created_at
     FROM match_records m
     JOIN resumes r ON r.id = m.resume_id AND r.owner_id = m.owner_id
     WHERE m.owner_id = $1
       AND m.kind = 'seeker_resume_target'
     ORDER BY m.created_at DESC
       LIMIT $2 OFFSET $3`,
    [ownerId, safeLimit, safeOffset],
  );
  return result.rows.map(mapSeekerMatch);
}

export async function createSeekerMatch({
  ownerId,
  resumeId,
  targetTitle,
  targetDescription,
  evaluation,
}: {
  ownerId: string;
  resumeId: string;
  targetTitle: string;
  targetDescription: string;
  evaluation: {
    analysis: MatchAnalysis;
    scoring: MatchScoring;
    meta: { model: string; generatedAt: string; usage: ResumeAiUsage };
  };
}): Promise<SeekerMatchRecord> {
  const result = await query<{ id: string }>(
    `INSERT INTO match_records (
       owner_id, kind, resume_id, target_title, target_description,
       overall_score, match_level, dimension_scores, analysis, model, usage
     )
     VALUES ($1, 'seeker_resume_target', $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10::jsonb)
     RETURNING id`,
    [
      ownerId,
      resumeId,
      targetTitle,
      targetDescription,
      evaluation.scoring.overallScore,
      evaluation.scoring.matchLevel,
      JSON.stringify(evaluation.scoring),
      JSON.stringify(evaluation.analysis),
      evaluation.meta.model,
      JSON.stringify(evaluation.meta.usage),
    ],
  );
  const record = await getSeekerMatch(ownerId, result.rows[0].id);
  if (!record) throw new Error("Created seeker match could not be read back");
  return record;
}

export async function deleteSeekerMatch(ownerId: string, matchId: string) {
  const result = await query(
    `DELETE FROM match_records
     WHERE id = $1
       AND owner_id = $2
       AND kind = 'seeker_resume_target'`,
    [matchId, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function saveSeekerResumeDeepAnalysis({
  ownerId,
  resumeId,
  data,
}: {
  ownerId: string;
  resumeId: string;
  data: ResumeAiAnalysisData;
}) {
  const result = await query<{ id: string }>(
    `INSERT INTO ai_analyses (
       owner_id, kind, resume_id, model, prompt_tokens, completion_tokens,
       total_tokens, usage, result
     )
     VALUES (
       $1, 'resume_deep', $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb
     )
     RETURNING id`,
    [
      ownerId,
      resumeId,
      data.meta.model,
      data.meta.usage.promptTokens,
      data.meta.usage.completionTokens,
      data.meta.usage.totalTokens,
      JSON.stringify(data.meta.usage),
      JSON.stringify(data),
    ],
  );
  return result.rows[0].id;
}

export async function listSeekerResumeDeepAnalyses(
  ownerId: string,
  resumeId: string,
  limit = 20,
  offset = 0,
): Promise<SeekerDeepAnalysisRecord[]> {
  const safeLimit = Math.min(30, Math.max(1, Math.trunc(limit)));
  const safeOffset = Math.max(0, Math.trunc(offset));
  const result = await query<{
    id: string;
    resume_id: string;
    result: ResumeAiAnalysisData;
    created_at: Date;
  }>(
    `SELECT id, resume_id, result, created_at
     FROM ai_analyses
     WHERE owner_id = $1
       AND resume_id = $2
       AND candidate_id IS NULL
       AND kind = 'resume_deep'
     ORDER BY created_at DESC
       LIMIT $3 OFFSET $4`,
    [ownerId, resumeId, safeLimit, safeOffset],
  );
  return result.rows.map((row) => ({
    id: row.id,
    resumeId: row.resume_id,
    data: row.result,
    createdAt: toIso(row.created_at),
  }));
}

export async function deleteSeekerResumeDeepAnalysis(
  ownerId: string,
  resumeId: string,
  analysisId: string,
) {
  const result = await query(
    `DELETE FROM ai_analyses
     WHERE id = $1
       AND owner_id = $2
       AND resume_id = $3
       AND candidate_id IS NULL
       AND kind = 'resume_deep'`,
    [analysisId, ownerId, resumeId],
  );
  return (result.rowCount ?? 0) > 0;
}
