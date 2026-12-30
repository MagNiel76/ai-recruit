import type { ParsedResumeData } from "@/lib/resume-parser/types";
import type { ResumeAiAnalysisData } from "@/lib/resume-ai/types";
import type { JdAnalysisData, ResumeJdAnalysis } from "@/lib/jd/types";
import type {
  MatchAnalysis,
  MatchLevel,
  MatchScoring,
} from "@/lib/matching/types";
import type { ResumeAiUsage } from "@/lib/resume-ai/types";

export type CandidateStage =
  | "new"
  | "screening"
  | "interview"
  | "offer"
  | "archived";

export const CANDIDATE_STAGE_OPTIONS: ReadonlyArray<{
  value: CandidateStage;
  label: string;
}> = [
  { value: "new", label: "新简历" },
  { value: "screening", label: "初筛通过" },
  { value: "interview", label: "面试中" },
  { value: "offer", label: "已发 Offer" },
  { value: "archived", label: "已归档" },
];

export function candidateStageLabel(stage: CandidateStage) {
  return (
    CANDIDATE_STAGE_OPTIONS.find((item) => item.value === stage)?.label ??
    "未知阶段"
  );
}

export type RecruiterCandidateSummary = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  location: string | null;
  roleTitle: string | null;
  currentCompany: string | null;
  yearsLabel: string | null;
  skills: string[];
  stage: CandidateStage;
  isFavorite: boolean;
  resumeId: string;
  fileName: string;
  fileType: "pdf" | "docx";
  hasDeepAnalysis: boolean;
  latestMatchScore: number | null;
  latestMatchJobTitle: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RecruiterCandidateMatch = {
  id: string;
  jobId: string;
  jobTitle: string;
  overallScore: number;
  matchLevel: "strong" | "good" | "moderate" | "low";
  createdAt: string;
};

export type RecruiterCandidateAnalysisRecord = {
  id: string;
  data: ResumeAiAnalysisData;
  createdAt: string;
};

export type RecruiterCandidateDetail = RecruiterCandidateSummary & {
  resume: {
    id: string;
    title: string;
    fileName: string;
    fileType: "pdf" | "docx";
    mimeType: string;
    fileSize: number;
    characterCount: number;
    createdAt: string;
    parsed: ParsedResumeData;
  };
  latestAnalysis: RecruiterCandidateAnalysisRecord | null;
  analysisHistory: RecruiterCandidateAnalysisRecord[];
  matches: RecruiterCandidateMatch[];
};

export type RecruiterResumeListItem = {
  id: string;
  title: string;
  fileName: string;
  fileType: "pdf" | "docx";
  fileSize: number;
  characterCount: number;
  createdAt: string;
  candidateId: string | null;
  candidateName: string | null;
};

export type RecruiterResumeImportResponse =
  | {
      ok: true;
      candidateId: string;
      resumeId: string;
      data: ParsedResumeData;
    }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
      };
    };

export type RecruiterJobStatus = "open" | "closed";

export type RecruiterJobSummary = {
  id: string;
  title: string;
  company: string;
  department: string | null;
  location: string | null;
  employmentType: string | null;
  salaryRange: string | null;
  openings: number;
  status: RecruiterJobStatus;
  rawDescription: string;
  structuredProfile: ResumeJdAnalysis;
  analysisModel: string | null;
  matchCount: number;
  averageMatch: number | null;
  createdAt: string;
  updatedAt: string;
};

export type RecruiterJobInput = {
  title: string;
  company: string;
  department?: string | null;
  location?: string | null;
  employmentType?: string | null;
  salaryRange?: string | null;
  openings: number;
  rawDescription: string;
};

export type RecruiterJobResponse =
  | { ok: true; data: RecruiterJobSummary }
  | { ok: false; error: { code: string; message: string } };

export type RecruiterJdAnalysisRecord = {
  id: string;
  data: JdAnalysisData;
  createdAt: string;
};

export type RecruiterMatchRecord = {
  id: string;
  candidateId: string;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  overallScore: number;
  matchLevel: MatchLevel;
  analysis: MatchAnalysis;
  scoring: MatchScoring;
  model: string;
  usage: ResumeAiUsage;
  createdAt: string;
};
