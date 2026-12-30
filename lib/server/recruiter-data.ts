if (typeof window !== "undefined") {
  throw new Error(
    "招聘方数据访问模块不能在浏览器中运行。",
  );
}

import type {
  CandidateStage,
  RecruiterCandidateAnalysisRecord,
  RecruiterCandidateDetail,
  RecruiterCandidateMatch,
  RecruiterCandidateSummary,
  RecruiterResumeListItem,
} from "@/lib/recruiters/types";
import type { ResumeAiAnalysisData } from "@/lib/resume-ai/types";
import type { ParsedResumeData } from "@/lib/resume-parser/types";
import { query, withTransaction } from "./db";

type CandidateSummaryRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  location: string | null;
  role_title: string | null;
  current_company: string | null;
  years_label: string | null;
  skills: unknown;
  stage: CandidateStage;
  is_favorite: boolean;
  resume_id: string;
  file_name: string;
  file_type: "pdf" | "docx";
  has_deep_analysis: boolean;
  latest_match_score: number | null;
  latest_match_job_title: string | null;
  created_at: Date;
  updated_at: Date;
};

type CandidateDetailRow = CandidateSummaryRow & {
  resume_title: string;
  mime_type: string;
  file_size: number;
  character_count: number;
  parsed_data: ParsedResumeData;
  resume_created_at: Date;
};

function toIso(value: Date | string) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function candidateNameFromParsed(parsed: ParsedResumeData) {
  const recognized = parsed.structured.basicInfo.name?.trim();
  if (recognized) return recognized.slice(0, 80);
  const fallback = parsed.fileName.replace(/\.[^.]+$/, "").trim();
  return (fallback || "未命名候选人").slice(0, 80);
}

function mapCandidateSummary(
  row: CandidateSummaryRow,
): RecruiterCandidateSummary {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    location: row.location,
    roleTitle: row.role_title,
    currentCompany: row.current_company,
    yearsLabel: row.years_label,
    skills: toStringArray(row.skills),
    stage: row.stage,
    isFavorite: row.is_favorite,
    resumeId: row.resume_id,
    fileName: row.file_name,
    fileType: row.file_type,
    hasDeepAnalysis: row.has_deep_analysis,
    latestMatchScore: row.latest_match_score,
    latestMatchJobTitle: row.latest_match_job_title,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function importRecruiterResume({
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
  const basic = parsed.structured.basicInfo;
  const work = parsed.structured.workExperience;
  const name = candidateNameFromParsed(parsed);
  const currentRole = work.find((item) => item.role)?.role ?? null;
  const currentCompany =
    work.find((item) => item.company)?.company ?? null;
  const skills = parsed.structured.skills.slice(0, 80);

  return withTransaction(async (client) => {
    const resumeResult = await client.query<{ id: string }>(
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
        mimeType || (parsed.fileType === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        parsed.fileSize,
        buffer,
        parsed.extractedText,
        parsed.characterCount,
        JSON.stringify(parsed),
      ],
    );
    const resumeId = resumeResult.rows[0].id;

    const candidateResult = await client.query<{ id: string }>(
      `INSERT INTO candidates (
         owner_id, resume_id, name, email, phone, location,
         role_title, current_company, years_label, skills
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       RETURNING id`,
      [
        ownerId,
        resumeId,
        name,
        basic.email,
        basic.phone,
        basic.location,
        currentRole,
        currentCompany,
        parsed.structured.yearsOfExperience.label,
        JSON.stringify(skills),
      ],
    );

    return {
      candidateId: candidateResult.rows[0].id,
      resumeId,
    };
  });
}

export async function getRecruiterCandidates(
  ownerId: string,
  limit?: number,
  offset = 0,
): Promise<RecruiterCandidateSummary[]> {
  const params: unknown[] = [ownerId];
  let paginationSql = "";
  if (limit !== undefined) {
    params.push(
      Math.min(50, Math.max(1, Math.trunc(limit))),
      Math.max(0, Math.trunc(offset)),
    );
    paginationSql = "LIMIT $2 OFFSET $3";
  }
  const result = await query<CandidateSummaryRow>(
    `SELECT
       c.id, c.name, c.email, c.phone, c.location, c.role_title,
       c.current_company, c.years_label, c.skills, c.stage,
       c.is_favorite, c.resume_id, c.created_at, c.updated_at,
       r.file_name, r.file_type,
       EXISTS (
         SELECT 1 FROM ai_analyses a
         WHERE a.candidate_id = c.id
           AND a.owner_id = c.owner_id
           AND a.kind = 'resume_deep'
       ) AS has_deep_analysis,
       latest_match.overall_score AS latest_match_score,
       latest_match.job_title AS latest_match_job_title
     FROM candidates c
     JOIN resumes r ON r.id = c.resume_id
     LEFT JOIN LATERAL (
       SELECT m.overall_score, j.title AS job_title
       FROM match_records m
       JOIN jobs j ON j.id = m.job_id AND j.owner_id = m.owner_id
       WHERE m.candidate_id = c.id
         AND m.owner_id = c.owner_id
         AND m.kind = 'recruiter_candidate_job'
       ORDER BY m.created_at DESC
       LIMIT 1
     ) latest_match ON true
     WHERE c.owner_id = $1
     ORDER BY c.is_favorite DESC, c.updated_at DESC, c.created_at DESC
     ${paginationSql}`,
    params,
  );
  return result.rows.map(mapCandidateSummary);
}

export async function countRecruiterCandidates(ownerId: string) {
  const result = await query<{ count: number }>(
    "SELECT count(*)::int AS count FROM candidates WHERE owner_id = $1",
    [ownerId],
  );
  return result.rows[0]?.count ?? 0;
}

export async function getRecruiterCandidate(
  ownerId: string,
  candidateId: string,
): Promise<RecruiterCandidateDetail | null> {
  const baseResult = await query<CandidateDetailRow>(
    `SELECT
       c.id, c.name, c.email, c.phone, c.location, c.role_title,
       c.current_company, c.years_label, c.skills, c.stage,
       c.is_favorite, c.resume_id, c.created_at, c.updated_at,
       r.title AS resume_title, r.file_name, r.file_type, r.mime_type,
       r.file_size, r.character_count, r.parsed_data,
       r.created_at AS resume_created_at,
       EXISTS (
         SELECT 1 FROM ai_analyses a
         WHERE a.candidate_id = c.id
           AND a.owner_id = c.owner_id
           AND a.kind = 'resume_deep'
       ) AS has_deep_analysis,
       latest_match.overall_score AS latest_match_score,
       latest_match.job_title AS latest_match_job_title
     FROM candidates c
     JOIN resumes r ON r.id = c.resume_id
     LEFT JOIN LATERAL (
       SELECT m.overall_score, j.title AS job_title
       FROM match_records m
       JOIN jobs j ON j.id = m.job_id AND j.owner_id = m.owner_id
       WHERE m.candidate_id = c.id
         AND m.owner_id = c.owner_id
         AND m.kind = 'recruiter_candidate_job'
       ORDER BY m.created_at DESC
       LIMIT 1
     ) latest_match ON true
     WHERE c.id = $1 AND c.owner_id = $2
     LIMIT 1`,
    [candidateId, ownerId],
  );
  const row = baseResult.rows[0];
  if (!row) return null;

  const [analysisHistory, matchResult] = await Promise.all([
    listCandidateDeepAnalyses(ownerId, candidateId, 20),
    query<{
      id: string;
      job_id: string;
      job_title: string;
      overall_score: number;
      match_level: RecruiterCandidateMatch["matchLevel"];
      created_at: Date;
    }>(
      `SELECT m.id, m.job_id, j.title AS job_title, m.overall_score,
              m.match_level, m.created_at
       FROM match_records m
       JOIN jobs j ON j.id = m.job_id AND j.owner_id = m.owner_id
       WHERE m.owner_id = $1
         AND m.candidate_id = $2
         AND m.kind = 'recruiter_candidate_job'
       ORDER BY m.created_at DESC`,
      [ownerId, candidateId],
    ),
  ]);

  const matches: RecruiterCandidateMatch[] = matchResult.rows.map(
    (match) => ({
      id: match.id,
      jobId: match.job_id,
      jobTitle: match.job_title,
      overallScore: match.overall_score,
      matchLevel: match.match_level,
      createdAt: toIso(match.created_at),
    }),
  );

  return {
    ...mapCandidateSummary(row),
    resume: {
      id: row.resume_id,
      title: row.resume_title,
      fileName: row.file_name,
      fileType: row.file_type,
      mimeType: row.mime_type,
      fileSize: row.file_size,
      characterCount: row.character_count,
      createdAt: toIso(row.resume_created_at),
      parsed: row.parsed_data,
    },
    latestAnalysis: analysisHistory[0] ?? null,
    analysisHistory,
    matches,
  };
}

export async function listCandidateDeepAnalyses(
  ownerId: string,
  candidateId: string,
  limit = 20,
  offset = 0,
): Promise<RecruiterCandidateAnalysisRecord[]> {
  const safeLimit = Math.min(30, Math.max(1, Math.trunc(limit)));
  const safeOffset = Math.max(0, Math.trunc(offset));
  const result = await query<{
    id: string;
    result: ResumeAiAnalysisData;
    created_at: Date;
  }>(
    `SELECT id, result, created_at
     FROM ai_analyses
     WHERE owner_id = $1
       AND candidate_id = $2
       AND kind = 'resume_deep'
     ORDER BY created_at DESC
       LIMIT $3 OFFSET $4`,
    [ownerId, candidateId, safeLimit, safeOffset],
  );
  return result.rows.map((row) => ({
    id: row.id,
    data: row.result,
    createdAt: toIso(row.created_at),
  }));
}

export async function deleteCandidateDeepAnalysis(
  ownerId: string,
  candidateId: string,
  analysisId: string,
) {
  const result = await query(
    `DELETE FROM ai_analyses
     WHERE id = $1
       AND owner_id = $2
       AND candidate_id = $3
       AND kind = 'resume_deep'`,
    [analysisId, ownerId, candidateId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function updateRecruiterCandidate(
  ownerId: string,
  candidateId: string,
  patch: { isFavorite?: boolean; stage?: CandidateStage },
) {
  const sets: string[] = [];
  const params: unknown[] = [candidateId, ownerId];

  if (typeof patch.isFavorite === "boolean") {
    params.push(patch.isFavorite);
    sets.push(`is_favorite = $${params.length}`);
  }
  if (patch.stage) {
    params.push(patch.stage);
    sets.push(`stage = $${params.length}`);
  }
  if (sets.length === 0) return false;

  const result = await query(
    `UPDATE candidates
     SET ${sets.join(", ")}, updated_at = now()
     WHERE id = $1 AND owner_id = $2`,
    params,
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteRecruiterCandidate(
  ownerId: string,
  candidateId: string,
) {
  return withTransaction(async (client) => {
    const found = await client.query<{ resume_id: string }>(
      `SELECT resume_id FROM candidates
       WHERE id = $1 AND owner_id = $2
       FOR UPDATE`,
      [candidateId, ownerId],
    );
    const row = found.rows[0];
    if (!row) return false;

    await client.query(
      "DELETE FROM resumes WHERE id = $1 AND owner_id = $2",
      [row.resume_id, ownerId],
    );
    return true;
  });
}

export async function listRecruiterResumes(
  ownerId: string,
  limit?: number,
  offset = 0,
): Promise<RecruiterResumeListItem[]> {
  const params: unknown[] = [ownerId];
  let paginationSql = "";
  if (limit !== undefined) {
    params.push(
      Math.min(50, Math.max(1, Math.trunc(limit))),
      Math.max(0, Math.trunc(offset)),
    );
    paginationSql = "LIMIT $2 OFFSET $3";
  }
  const result = await query<{
    id: string;
    title: string;
    file_name: string;
    file_type: "pdf" | "docx";
    file_size: number;
    character_count: number;
    created_at: Date;
    candidate_id: string | null;
    candidate_name: string | null;
  }>(
    `SELECT r.id, r.title, r.file_name, r.file_type, r.file_size,
            r.character_count, r.created_at,
            c.id AS candidate_id, c.name AS candidate_name
     FROM resumes r
     LEFT JOIN candidates c ON c.resume_id = r.id AND c.owner_id = r.owner_id
     WHERE r.owner_id = $1
     ORDER BY r.created_at DESC
     ${paginationSql}`,
    params,
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    fileName: row.file_name,
    fileType: row.file_type,
    fileSize: row.file_size,
    characterCount: row.character_count,
    createdAt: toIso(row.created_at),
    candidateId: row.candidate_id,
    candidateName: row.candidate_name,
  }));
}

export async function countRecruiterResumes(ownerId: string) {
  const result = await query<{ count: number }>(
    "SELECT count(*)::int AS count FROM resumes WHERE owner_id = $1",
    [ownerId],
  );
  return result.rows[0]?.count ?? 0;
}

export async function getCandidateResumeForAnalysis(
  ownerId: string,
  candidateId: string,
) {
  const result = await query<{
    candidate_id: string;
    resume_id: string;
    candidate_name: string;
    extracted_text: string;
  }>(
    `SELECT c.id AS candidate_id, c.resume_id, c.name AS candidate_name,
            r.extracted_text
     FROM candidates c
     JOIN resumes r ON r.id = c.resume_id
     WHERE c.id = $1 AND c.owner_id = $2
     LIMIT 1`,
    [candidateId, ownerId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    candidateId: row.candidate_id,
    resumeId: row.resume_id,
    candidateName: row.candidate_name,
    extractedText: row.extracted_text,
  };
}

export async function saveResumeDeepAnalysis({
  ownerId,
  candidateId,
  resumeId,
  data,
}: {
  ownerId: string;
  candidateId: string;
  resumeId: string;
  data: ResumeAiAnalysisData;
}) {
  return withTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO ai_analyses (
         owner_id, kind, resume_id, candidate_id, model,
         prompt_tokens, completion_tokens, total_tokens, usage, result
       )
       VALUES ($1, 'resume_deep', $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
       RETURNING id`,
      [
        ownerId,
        resumeId,
        candidateId,
        data.meta.model,
        data.meta.usage.promptTokens,
        data.meta.usage.completionTokens,
        data.meta.usage.totalTokens,
        JSON.stringify(data.meta.usage),
        JSON.stringify(data),
      ],
    );
    await client.query(
      "UPDATE candidates SET updated_at = now() WHERE id = $1 AND owner_id = $2",
      [candidateId, ownerId],
    );
    return inserted.rows[0].id;
  });
}
