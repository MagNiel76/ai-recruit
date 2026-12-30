if (typeof window !== "undefined") {
  throw new Error(
    "模拟面试数据访问模块不能在浏览器中运行。",
  );
}

import type {
  InterviewAnswerRecord,
  InterviewQuestion,
  InterviewSessionRecord,
  InterviewSessionStatus,
  InterviewSummary,
} from "@/lib/seeker-ai/types";
import type { ResumeAiUsage } from "@/lib/resume-ai/types";
import { query, withTransaction } from "./db";

type SessionRow = {
  id: string;
  resume_id: string | null;
  target_role: string;
  job_description: string | null;
  questions: InterviewQuestion[];
  answers: InterviewAnswerRecord[];
  summary: InterviewSummary | null;
  overall_score: number | null;
  status: InterviewSessionStatus;
  model: string | null;
  usage: ResumeAiUsage;
  created_at: Date;
  updated_at: Date;
};

function toIso(value: Date | string) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function normalizeUsage(value: unknown): ResumeAiUsage {
  const record =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  const numberOrZero = (input: unknown) =>
    typeof input === "number" && Number.isFinite(input) ? input : 0;
  const usage: ResumeAiUsage = {
    promptTokens: numberOrZero(record.promptTokens),
    completionTokens: numberOrZero(record.completionTokens),
    totalTokens: numberOrZero(record.totalTokens),
  };
  if (typeof record.cachedTokens === "number") {
    usage.cachedTokens = record.cachedTokens;
  }
  if (typeof record.reasoningTokens === "number") {
    usage.reasoningTokens = record.reasoningTokens;
  }
  return usage;
}

function addUsage(
  left: ResumeAiUsage,
  right: ResumeAiUsage,
): ResumeAiUsage {
  const usage: ResumeAiUsage = {
    promptTokens: left.promptTokens + right.promptTokens,
    completionTokens: left.completionTokens + right.completionTokens,
    totalTokens: left.totalTokens + right.totalTokens,
  };
  const cachedTokens =
    (left.cachedTokens ?? 0) + (right.cachedTokens ?? 0);
  if (left.cachedTokens !== undefined || right.cachedTokens !== undefined) {
    usage.cachedTokens = cachedTokens;
  }
  const reasoningTokens =
    (left.reasoningTokens ?? 0) + (right.reasoningTokens ?? 0);
  if (
    left.reasoningTokens !== undefined ||
    right.reasoningTokens !== undefined
  ) {
    usage.reasoningTokens = reasoningTokens;
  }
  return usage;
}

function mapSession(row: SessionRow): InterviewSessionRecord {
  return {
    id: row.id,
    resumeId: row.resume_id,
    targetRole: row.target_role,
    jobDescription: row.job_description,
    questions: row.questions,
    answers: row.answers,
    summary: row.summary,
    overallScore: row.overall_score,
    status: row.status,
    model: row.model,
    usage: normalizeUsage(row.usage),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function getInterviewSession(
  ownerId: string,
  sessionId: string,
): Promise<InterviewSessionRecord | null> {
  const result = await query<SessionRow>(
    `SELECT * FROM interview_sessions
     WHERE id = $1 AND owner_id = $2
     LIMIT 1`,
    [sessionId, ownerId],
  );
  const row = result.rows[0];
  return row ? mapSession(row) : null;
}

export async function getLatestActiveInterview(
  ownerId: string,
): Promise<InterviewSessionRecord | null> {
  const result = await query<SessionRow>(
    `SELECT * FROM interview_sessions
     WHERE owner_id = $1 AND status = 'active'
     ORDER BY updated_at DESC
     LIMIT 1`,
    [ownerId],
  );
  const row = result.rows[0];
  return row ? mapSession(row) : null;
}

export async function listInterviewSessions(
  ownerId: string,
  limit = 6,
  offset = 0,
): Promise<InterviewSessionRecord[]> {
  const safeLimit = Math.min(30, Math.max(1, Math.trunc(limit)));
  const safeOffset = Math.max(0, Math.trunc(offset));
  const result = await query<SessionRow>(
    `SELECT * FROM interview_sessions
     WHERE owner_id = $1
     ORDER BY updated_at DESC
      LIMIT $2 OFFSET $3`,
    [ownerId, safeLimit, safeOffset],
  );
  return result.rows.map(mapSession);
}

export async function createInterviewSession({
  ownerId,
  resumeId,
  targetRole,
  jobDescription,
  questionsData,
}: {
  ownerId: string;
  resumeId: string | null;
  targetRole: string;
  jobDescription: string | null;
  questionsData: {
    questions: InterviewQuestion[];
    meta: { model: string; usage: ResumeAiUsage };
  };
}): Promise<InterviewSessionRecord> {
  const inserted = await query<{ id: string }>(
    `INSERT INTO interview_sessions (
       owner_id, resume_id, target_role, job_description, questions,
       model, usage
     )
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb)
     RETURNING id`,
    [
      ownerId,
      resumeId,
      targetRole,
      jobDescription,
      JSON.stringify(questionsData.questions),
      questionsData.meta.model,
      JSON.stringify(questionsData.meta.usage),
    ],
  );
  const session = await getInterviewSession(
    ownerId,
    inserted.rows[0].id,
  );
  if (!session) throw new Error("Created interview session could not be read back");
  return session;
}

export type InterviewAppendResult =
  | { status: "ok"; session: InterviewSessionRecord }
  | { status: "not_found" | "not_active" | "conflict" | "incomplete" };

export async function appendInterviewAnswer({
  ownerId,
  sessionId,
  expectedIndex,
  answerRecord,
}: {
  ownerId: string;
  sessionId: string;
  expectedIndex: number;
  answerRecord: InterviewAnswerRecord;
}): Promise<InterviewAppendResult> {
  return withTransaction(async (client) => {
    const found = await client.query<SessionRow>(
      `SELECT * FROM interview_sessions
       WHERE id = $1 AND owner_id = $2
       FOR UPDATE`,
      [sessionId, ownerId],
    );
    const row = found.rows[0];
    if (!row) return { status: "not_found" };
    const session = mapSession(row);
    if (session.status !== "active") return { status: "not_active" };
    if (
      session.answers.length !== expectedIndex ||
      expectedIndex >= session.questions.length
    ) {
      return { status: "conflict" };
    }

    const answers = [...session.answers, answerRecord];
    const usage = addUsage(session.usage, answerRecord.usage);
    const updated = await client.query<SessionRow>(
      `UPDATE interview_sessions
       SET answers = $1::jsonb, usage = $2::jsonb, updated_at = now()
       WHERE id = $3 AND owner_id = $4
       RETURNING *`,
      [JSON.stringify(answers), JSON.stringify(usage), sessionId, ownerId],
    );
    return {
      status: "ok",
      session: mapSession(updated.rows[0]),
    };
  });
}

export async function saveInterviewSummary({
  ownerId,
  sessionId,
  summary,
  usageDelta,
}: {
  ownerId: string;
  sessionId: string;
  summary: InterviewSummary;
  usageDelta: ResumeAiUsage;
}): Promise<InterviewAppendResult> {
  return withTransaction(async (client) => {
    const found = await client.query<SessionRow>(
      `SELECT * FROM interview_sessions
       WHERE id = $1 AND owner_id = $2
       FOR UPDATE`,
      [sessionId, ownerId],
    );
    const row = found.rows[0];
    if (!row) return { status: "not_found" };
    const session = mapSession(row);
    if (session.status !== "active") return { status: "not_active" };
    if (session.answers.length !== session.questions.length) {
      return { status: "incomplete" };
    }
    const usage = addUsage(session.usage, usageDelta);
    const updated = await client.query<SessionRow>(
      `UPDATE interview_sessions
       SET summary = $1::jsonb, overall_score = $2, status = 'completed',
           usage = $3::jsonb, updated_at = now()
       WHERE id = $4 AND owner_id = $5
       RETURNING *`,
      [
        JSON.stringify(summary),
        summary.overallScore,
        JSON.stringify(usage),
        sessionId,
        ownerId,
      ],
    );
    return {
      status: "ok",
      session: mapSession(updated.rows[0]),
    };
  });
}

export async function deleteInterviewSession(
  ownerId: string,
  sessionId: string,
) {
  const result = await query(
    "DELETE FROM interview_sessions WHERE id = $1 AND owner_id = $2",
    [sessionId, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function abandonInterviewSession(
  ownerId: string,
  sessionId: string,
) {
  const result = await query<{ id: string }>(
    `UPDATE interview_sessions
     SET status = 'abandoned', updated_at = now()
     WHERE id = $1 AND owner_id = $2 AND status = 'active'
     RETURNING id`,
    [sessionId, ownerId],
  );
  return Boolean(result.rows[0]);
}
