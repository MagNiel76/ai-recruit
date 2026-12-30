import { NextResponse } from "next/server";

import type { RecruiterResumeImportResponse } from "@/lib/recruiters/types";
import { ResumeParserError } from "@/lib/resume-parser/errors";
import {
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { importRecruiterResume } from "@/lib/server/recruiter-data";
import { parseResumeUploadRequest } from "@/lib/server/resume-upload";
import { recordProductEvent } from "@/lib/server/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("recruiter");
    await enforceRateLimit(
      `upload:${user.id}`,
      30,
      60 * 60_000,
      "简历上传过于频繁，",
    );
    const { parsed, buffer, mimeType } =
      await parseResumeUploadRequest(request);
    const { candidateId, resumeId } = await importRecruiterResume({
      ownerId: user.id,
      parsed,
      buffer,
      mimeType,
    });
    await recordProductEvent("resume_uploaded", {
      userId: user.id,
      role: user.role,
      properties: { fileType: parsed.fileType ?? mimeType },
    });
    const response: RecruiterResumeImportResponse = {
      ok: true,
      candidateId,
      resumeId,
      data: parsed,
    };
    return NextResponse.json(response, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ResumeParserError) {
      const response: RecruiterResumeImportResponse = {
        ok: false,
        error: { code: error.code, message: error.message },
      };
      return NextResponse.json(response, {
        status: error.status,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return handleApiError(error, {
      logLabel: "Recruiter resume import error",
      fallbackCode: "PARSE_FAILED",
      fallbackMessage: "简历解析或保存失败，请稍后重试。",
    });
  }
}
