import type {
  MatchAnalysis,
  MatchLevel,
  MatchScoring,
} from "@/lib/matching/types";
import type { ParsedResumeData } from "@/lib/resume-parser/types";
import type { ResumeAiAnalysisData, ResumeAiUsage } from "@/lib/resume-ai/types";

export type SeekerResumeSummary = {
  id: string;
  title: string;
  fileName: string;
  fileType: "pdf" | "docx";
  fileSize: number;
  characterCount: number;
  createdAt: string;
  name: string;
  headline: string | null;
  skills: string[];
  yearsLabel: string | null;
};

export type SeekerResumeDetail = SeekerResumeSummary & {
  parsed: ParsedResumeData;
};

export type SeekerResumeUploadResponse =
  | {
      ok: true;
      resumeId: string;
      data: SeekerResumeSummary;
    }
  | {
      ok: false;
      error: { code: string; message: string };
    };

export type SeekerOptimizationData = {
  analysis: import("@/lib/seeker-ai/types").ResumeOptimizationAnalysis;
  meta: {
    model: string;
    generatedAt: string;
    usage: ResumeAiUsage;
  };
};

export type SeekerOptimizationRecord = {
  id: string;
  resumeId: string;
  data: SeekerOptimizationData;
  createdAt: string;
};

export type SeekerMatchRecord = {
  id: string;
  resumeId: string;
  resumeName: string;
  targetTitle: string;
  targetDescription: string;
  overallScore: number;
  matchLevel: MatchLevel;
  analysis: MatchAnalysis;
  scoring: MatchScoring;
  model: string;
  usage: ResumeAiUsage;
  createdAt: string;
};

export type SeekerDeepAnalysisRecord = {
  id: string;
  resumeId: string;
  data: ResumeAiAnalysisData;
  createdAt: string;
};
