export const RESUME_AI_ENDPOINT = "/api/recruiters/resume-deep-analysis";

export const RESUME_AI_MAX_RESUME_CHARS = 30_000;
export const RESUME_AI_MIN_RESUME_CHARS = 80;
export const RESUME_AI_MAX_REQUEST_BYTES = 256 * 1024;
export const RESUME_AI_STRENGTH_MIN = 3;
export const RESUME_AI_STRENGTH_MAX = 5;
export const RESUME_AI_INTERVIEW_QUESTION_COUNT = 5;

export type ResumeAiInsight = {
  assessment: string;
  evidence: string[];
  needsVerification: boolean;
};

export type ResumeAiProfile = {
  summary: ResumeAiInsight;
  professionalBackground: ResumeAiInsight;
  yearsOfExperience: ResumeAiInsight;
  coreSkills: ResumeAiInsight[];
  careerDirection: ResumeAiInsight;
};

export type ResumeAiWorkItem = {
  company: string | null;
  role: string | null;
  period: string | null;
  responsibilities: ResumeAiInsight;
  achievements: ResumeAiInsight[];
  levelAssessment: ResumeAiInsight;
};

export type ResumeAiEducationItem = {
  school: string | null;
  major: string | null;
  degree: string | null;
  period: string | null;
  analysis: ResumeAiInsight;
};

export type ResumeAiEducation = {
  overall: ResumeAiInsight;
  items: ResumeAiEducationItem[];
};

export type ResumeAiProjectItem = {
  name: string | null;
  role: string | null;
  period: string | null;
  analysis: ResumeAiInsight;
  achievements: ResumeAiInsight[];
};

export type ResumeAiProjectExperience = {
  overall: ResumeAiInsight;
  items: ResumeAiProjectItem[];
};

export type ResumeAiCompetencyKey =
  | "professional"
  | "communication"
  | "projectManagement"
  | "problemSolving";

export type ResumeAiCompetencies = Record<
  ResumeAiCompetencyKey,
  ResumeAiInsight
>;

export type ResumeAiStrength = {
  title: string;
  assessment: string;
  evidence: string[];
  needsVerification: boolean;
};

export type ResumeAiRiskCategory =
  | "信息缺失"
  | "成果缺少量化依据"
  | "技能描述不具体"
  | "其他";

export type ResumeAiRisk = {
  category: ResumeAiRiskCategory;
  finding: string;
  evidence: string[];
  verificationSuggestion: string;
};

export type ResumeAiInterviewQuestion = {
  question: string;
  purpose: string;
  followUp: string;
  evidence: string[];
};

export type ResumeAiAnalysis = {
  profile: ResumeAiProfile;
  workExperience: {
    overall: ResumeAiInsight;
    items: ResumeAiWorkItem[];
  };
  education: ResumeAiEducation;
  projectExperience: ResumeAiProjectExperience;
  competencies: ResumeAiCompetencies;
  strengths: ResumeAiStrength[];
  risks: ResumeAiRisk[];
  interviewQuestions: ResumeAiInterviewQuestion[];
};

export type ResumeAiUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens?: number;
  reasoningTokens?: number;
};

export type ResumeAiAnalysisMeta = {
  model: string;
  generatedAt: string;
  usage: ResumeAiUsage;
};

export type ResumeAiAnalysisData = {
  analysis: ResumeAiAnalysis;
  meta: ResumeAiAnalysisMeta;
};

export type ResumeAiErrorCode =
  | "INVALID_REQUEST"
  | "CANDIDATE_NOT_FOUND"
  | "RESUME_TEXT_MISSING"
  | "RESUME_TEXT_TOO_SHORT"
  | "RESUME_TEXT_TOO_LONG"
  | "AI_NOT_CONFIGURED"
  | "AI_AUTHENTICATION_FAILED"
  | "AI_INSUFFICIENT_BALANCE"
  | "AI_RATE_LIMITED"
  | "AI_TIMEOUT"
  | "AI_UPSTREAM_UNAVAILABLE"
  | "AI_INVALID_RESPONSE"
  | "AI_INCOMPLETE_RESPONSE"
  | "AI_ANALYSIS_FAILED";

export type ResumeAiErrorBody = {
  ok: false;
  error: {
    code: ResumeAiErrorCode;
    message: string;
  };
};

export type ResumeAiSuccessBody = {
  ok: true;
  data: ResumeAiAnalysisData;
  recordId: string;
  createdAt: string;
};

export type ResumeAiResponse = ResumeAiSuccessBody | ResumeAiErrorBody;
