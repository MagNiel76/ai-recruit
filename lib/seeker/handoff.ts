export const INTERVIEW_HANDOFF_STORAGE_KEY =
  "ai-recruit:interview-handoff:v1";

export type InterviewHandoff = {
  resumeId: string;
  targetRole: string;
  jobDescription: string;
};

export function parseInterviewHandoff(
  value: string | null,
): InterviewHandoff | null {
  if (!value) return null;
  try {
    const record = JSON.parse(value) as Record<string, unknown>;
    if (
      typeof record.resumeId !== "string" ||
      typeof record.targetRole !== "string" ||
      typeof record.jobDescription !== "string"
    ) {
      return null;
    }
    const targetRole = record.targetRole.trim();
    const jobDescription = record.jobDescription.trim();
    if (
      !record.resumeId ||
      !targetRole ||
      targetRole.length > 120 ||
      jobDescription.length > 15_000
    ) {
      return null;
    }
    return {
      resumeId: record.resumeId,
      targetRole,
      jobDescription,
    };
  } catch {
    return null;
  }
}
