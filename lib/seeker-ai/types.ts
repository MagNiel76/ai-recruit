import type { ResumeAiUsage } from "@/lib/resume-ai/types";

export const OPTIMIZATION_SECTION_VALUES = [
  "个人简介",
  "工作经历",
  "项目经历",
  "技能",
  "教育经历",
  "其他",
] as const;

export type ResumeOptimizationSection =
  (typeof OPTIMIZATION_SECTION_VALUES)[number];

export type ResumeOptimizationChange = {
  section: ResumeOptimizationSection;
  title: string;
  original: string;
  revised: string;
  issue: string;
  reason: string;
};

export type ResumeOptimizationAnalysis = {
  overallDiagnosis: string;
  changes: ResumeOptimizationChange[];
  missingInfoToConfirm: string[];
};

export type ResumeOptimizationData = {
  analysis: ResumeOptimizationAnalysis;
  meta: {
    model: string;
    generatedAt: string;
    usage: ResumeAiUsage;
  };
};

export type InterviewQuestion = {
  question: string;
  focus: string;
  rationale: string;
  resumeEvidence: string[];
};

export type InterviewQuestionsData = {
  questions: InterviewQuestion[];
  meta: {
    model: string;
    generatedAt: string;
    usage: ResumeAiUsage;
  };
};

export const INTERVIEW_ANSWER_DIMENSIONS = [
  { key: "relevance", label: "问题相关性" },
  { key: "logic", label: "逻辑与结构" },
  { key: "specificity", label: "具体性与证据" },
  { key: "jobFit", label: "岗位契合度" },
] as const;

export type InterviewAnswerDimensionKey =
  (typeof INTERVIEW_ANSWER_DIMENSIONS)[number]["key"];

export type InterviewAnswerFeedback = {
  dimensionScores: Record<InterviewAnswerDimensionKey, number>;
  overallScore: number;
  strengths: string[];
  improvements: string[];
  polishedAnswer: string;
};

export type InterviewAnswerRecord = {
  questionIndex: number;
  question: string;
  answer: string;
  feedback: InterviewAnswerFeedback;
  model: string;
  usage: ResumeAiUsage;
  answeredAt: string;
};

export const INTERVIEW_SUMMARY_DIMENSIONS = [
  { key: "expression", label: "表达清晰度" },
  { key: "structure", label: "逻辑结构" },
  { key: "professionalDepth", label: "专业深度" },
  { key: "jobFit", label: "岗位契合度" },
  { key: "evidence", label: "案例与证据" },
] as const;

export type InterviewSummaryDimensionKey =
  (typeof INTERVIEW_SUMMARY_DIMENSIONS)[number]["key"];

export type InterviewSummary = {
  dimensionScores: Record<InterviewSummaryDimensionKey, number>;
  overallScore: number;
  strengths: string[];
  improvements: string[];
  practicePlan: string[];
  summary: string;
};

export type InterviewSessionStatus = "active" | "completed" | "abandoned";

export type InterviewSessionRecord = {
  id: string;
  resumeId: string | null;
  targetRole: string;
  jobDescription: string | null;
  questions: InterviewQuestion[];
  answers: InterviewAnswerRecord[];
  summary: InterviewSummary | null;
  overallScore: number | null;
  status: InterviewSessionStatus;
  model: string | null;
  usage: ResumeAiUsage;
  createdAt: string;
  updatedAt: string;
};

export type InterviewSessionStartResponse =
  | { ok: true; data: InterviewSessionRecord }
  | { ok: false; error: { code: string; message: string } };

export type InterviewAnswerResponse =
  | { ok: true; data: { session: InterviewSessionRecord; answer: InterviewAnswerRecord } }
  | { ok: false; error: { code: string; message: string } };

export type InterviewSummaryResponse =
  | { ok: true; data: InterviewSessionRecord }
  | { ok: false; error: { code: string; message: string } };
