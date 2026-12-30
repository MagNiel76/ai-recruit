import type { ResumeAiUsage } from "@/lib/resume-ai/types";

export const JD_MIN_DESCRIPTION_CHARS = 80;
export const JD_MAX_DESCRIPTION_CHARS = 15_000;
export const JD_MAX_TITLE_CHARS = 120;

export type JdEvidenceItem = {
  text: string;
  evidence: string[];
};

export type JdSkill = {
  skill: string;
  levelHint: string | null;
  evidence: string[];
};

export type JdIssueType =
  | "vague"
  | "unreasonable"
  | "potentially_unfair"
  | "missing_information"
  | "other";

export type JdIssue = {
  type: JdIssueType;
  quote: string | null;
  issue: string;
  suggestion: string;
};

export type ResumeJdAnalysis = {
  roleOverview: {
    title: string | null;
    seniority: string | null;
    domains: string[];
    experienceRequirement: string | null;
    educationRequirement: string | null;
    summary: string;
    evidence: string[];
  };
  responsibilities: JdEvidenceItem[];
  requiredQualifications: JdEvidenceItem[];
  preferredQualifications: JdEvidenceItem[];
  requiredSkills: JdSkill[];
  preferredSkills: JdSkill[];
  keywords: string[];
  issues: JdIssue[];
};

export type JdAnalysisData = {
  analysis: ResumeJdAnalysis;
  meta: {
    model: string;
    generatedAt: string;
    usage: ResumeAiUsage;
  };
};
