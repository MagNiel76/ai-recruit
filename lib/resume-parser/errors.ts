import type { ResumeParserErrorCode } from "./types";

const errorStatus: Record<ResumeParserErrorCode, number> = {
  INVALID_REQUEST: 400,
  FILE_MISSING: 400,
  UNSUPPORTED_FILE_TYPE: 415,
  FILE_TOO_LARGE: 413,
  INVALID_FILE_SIGNATURE: 415,
  ENCRYPTED_PDF: 422,
  CORRUPTED_FILE: 422,
  NO_TEXT: 422,
  PARSE_FAILED: 500,
};

export class ResumeParserError extends Error {
  readonly code: ResumeParserErrorCode;
  readonly status: number;

  constructor(code: ResumeParserErrorCode, message: string) {
    super(message);
    this.name = "ResumeParserError";
    this.code = code;
    this.status = errorStatus[code];
  }
}
