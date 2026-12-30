export const RESUME_MAX_FILE_SIZE = 10 * 1024 * 1024;
export const RESUME_MAX_PDF_PAGES = 20;
export const RESUME_MAX_DOCX_ENTRIES = 1500;
export const RESUME_MAX_DOCX_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
export const RESUME_MAX_DOCX_COMPRESSION_RATIO = 200;
export const RESUME_MAX_EXTRACTED_CHARS = 200_000;
export const RESUME_ACCEPT_ATTRIBUTE =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const RESUME_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/octet-stream",
  "",
] as const;

export type ResumeFileType = "pdf" | "docx";

export type ResumeBasicInfo = {
  name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  links: string[];
};

export type ResumeEducation = {
  id: string;
  school: string | null;
  major: string | null;
  degree: string | null;
  period: string | null;
};

export type ResumeWorkExperience = {
  id: string;
  company: string | null;
  role: string | null;
  period: string | null;
  description: string[];
  rawText: string;
  needsReview: boolean;
  reviewReasons: string[];
};

export type ResumeProjectExperience = {
  id: string;
  name: string | null;
  role: string | null;
  period: string | null;
  description: string[];
  rawText: string;
  needsReview: boolean;
  reviewReasons: string[];
};

export type YearsOfExperience = {
  value: number | null;
  label: string;
  basis: string;
  source: "calculated" | "stated" | "unknown";
  approximate: boolean;
};

export type ResumeStructuredData = {
  basicInfo: ResumeBasicInfo;
  education: ResumeEducation[];
  workExperience: ResumeWorkExperience[];
  projectExperience: ResumeProjectExperience[];
  skills: string[];
  yearsOfExperience: YearsOfExperience;
};

export type ResumeAnalysisItem = {
  id: string;
  title: string;
  detail: string;
};

export type ResumeAnalysis = {
  strengths: ResumeAnalysisItem[];
  highlights: ResumeAnalysisItem[];
  verificationItems: ResumeAnalysisItem[];
};

export type ParsedResumeData = {
  fileName: string;
  fileType: ResumeFileType;
  fileSize: number;
  extractedText: string;
  characterCount: number;
  meta: {
    pageCount: number | null;
    extractionMethod: "unpdf" | "mammoth";
    analysisMethod: "rule-based";
  };
  structured: ResumeStructuredData;
  analysis: ResumeAnalysis;
  warnings: string[];
};

export type ResumeParserErrorCode =
  | "INVALID_REQUEST"
  | "FILE_MISSING"
  | "UNSUPPORTED_FILE_TYPE"
  | "FILE_TOO_LARGE"
  | "INVALID_FILE_SIGNATURE"
  | "ENCRYPTED_PDF"
  | "CORRUPTED_FILE"
  | "NO_TEXT"
  | "PARSE_FAILED";

export type ResumeParserErrorBody = {
  ok: false;
  error: {
    code: ResumeParserErrorCode;
    message: string;
  };
};

export type ResumeParserSuccessBody = {
  ok: true;
  data: ParsedResumeData;
};

export type ResumeParserResponse =
  | ResumeParserSuccessBody
  | ResumeParserErrorBody;
