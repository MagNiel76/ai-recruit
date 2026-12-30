import { NextResponse } from "next/server";
import { ResumeParserError } from "@/lib/resume-parser/errors";
import type { ResumeParserErrorBody } from "@/lib/resume-parser/types";
import {
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { parseResumeUploadRequest } from "@/lib/server/resume-upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStoreHeaders = {
  "Cache-Control": "no-store",
};

function errorResponse(code: ResumeParserErrorBody["error"]["code"], message: string, status: number) {
  const body: ResumeParserErrorBody = {
    ok: false,
    error: { code, message },
  };
  return NextResponse.json(body, { status, headers: noStoreHeaders });
}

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

    const { parsed: data } = await parseResumeUploadRequest(request);

    return NextResponse.json(
      { ok: true, data },
      { status: 200, headers: noStoreHeaders },
    );
  } catch (error) {
    if (error instanceof ResumeParserError) {
      return errorResponse(error.code, error.message, error.status);
    }

    return handleApiError(error, {
      logLabel: "Resume parser API error",
      fallbackCode: "PARSE_FAILED",
      fallbackMessage: "简历解析失败，请确认文件内容完整后重试。",
    });
  }
}
