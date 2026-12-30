import { NextResponse } from "next/server";

import { ResumeParserError } from "@/lib/resume-parser/errors";
import type { SeekerResumeUploadResponse } from "@/lib/seeker/types";
import {
  ApiError,
  errorResponse,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { parseResumeUploadRequest } from "@/lib/server/resume-upload";
import { recordProductEvent } from "@/lib/server/events";
import {
  getSeekerResume,
  importSeekerResume,
  listSeekerResumes,
} from "@/lib/server/seeker-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser("seeker");
    const resumes = await listSeekerResumes(user.id);
    return NextResponse.json(
      { ok: true, data: resumes },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Seeker resumes list error",
      fallbackMessage: "简历列表加载失败，请稍后重试。",
    });
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("seeker");
    await enforceRateLimit(
      `upload:${user.id}`,
      30,
      60 * 60_000,
      "简历上传过于频繁，",
    );
    const { parsed, buffer, mimeType } =
      await parseResumeUploadRequest(request);
    const resumeId = await importSeekerResume({
      ownerId: user.id,
      parsed,
      buffer,
      mimeType,
    });
    const detail = await getSeekerResume(user.id, resumeId);
    if (!detail) {
      throw new ApiError("UPLOAD_FAILED", "简历保存后无法读取。", 500);
    }
    const { parsed: _parsed, ...summary } = detail;
    await recordProductEvent("resume_uploaded", {
      userId: user.id,
      role: user.role,
      properties: { fileType: parsed.fileType ?? mimeType },
    });
    const response: SeekerResumeUploadResponse = {
      ok: true,
      resumeId,
      data: summary,
    };
    return NextResponse.json(response, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ResumeParserError) {
      const response: SeekerResumeUploadResponse = {
        ok: false,
        error: { code: error.code, message: error.message },
      };
      return NextResponse.json(response, {
        status: error.status,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return handleApiError(error, {
      logLabel: "Seeker resume upload error",
      fallbackMessage: "简历解析或保存失败，请稍后重试。",
    });
  }
}
