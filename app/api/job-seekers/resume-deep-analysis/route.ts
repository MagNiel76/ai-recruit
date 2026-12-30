import { NextResponse } from "next/server";

import {
  RESUME_AI_MAX_RESUME_CHARS,
  RESUME_AI_MIN_RESUME_CHARS,
  type ResumeAiSuccessBody,
} from "@/lib/resume-ai/types";
import {
  errorResponse,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { analyzeResumeWithDeepSeek } from "@/lib/server/resume-ai";
import { resumeAiErrorResponse } from "@/lib/server/resume-ai-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import { isValidUuid } from "@/lib/server/validation";
import {
  getSeekerResumeForAi,
  saveSeekerResumeDeepAnalysis,
} from "@/lib/server/seeker-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStoreHeaders = { "Cache-Control": "no-store" };
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("seeker");
    requireAiAccess(user);
    await enforceRateLimit(
      `ai:${user.id}`,
      40,
      10 * 60_000,
      "AI 请求过于频繁，",
    );

    if (
      !(request.headers.get("content-type") ?? "")
        .toLowerCase()
        .startsWith("application/json")
    ) {
      return errorResponse(
        "INVALID_REQUEST",
        "AI 诊断请求格式不正确，请重新点击页面上的诊断按钮。",
        415,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "INVALID_REQUEST",
        "AI 诊断请求内容无法读取，请重新点击页面上的诊断按钮。",
        400,
      );
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return errorResponse(
        "INVALID_REQUEST",
        "AI 诊断请求格式不正确。",
        400,
      );
    }

    const resumeId = (body as Record<string, unknown>).resumeId;
    if (!isValidUuid(resumeId)) {
      return errorResponse("INVALID_REQUEST", "简历编号无效。", 400);
    }

    const resume = await getSeekerResumeForAi(user.id, resumeId);
    if (!resume) {
      return errorResponse(
        "RESUME_NOT_FOUND",
        "简历不存在或当前账号无权访问。",
        404,
      );
    }

    const extractedText = resume.extractedText.trim();
    if (extractedText.length < RESUME_AI_MIN_RESUME_CHARS) {
      return errorResponse(
        "RESUME_TEXT_TOO_SHORT",
        "可诊断的简历文字过少，请确认文件内容完整后重新上传。",
        400,
      );
    }
    if (extractedText.length > RESUME_AI_MAX_RESUME_CHARS) {
      return errorResponse(
        "RESUME_TEXT_TOO_LONG",
        `简历文字超过 ${RESUME_AI_MAX_RESUME_CHARS.toLocaleString("zh-CN")} 个字符，无法进行 AI 诊断，请精简后重新上传。`,
        413,
      );
    }

    const { data, recordId } = await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "seeker_resume_diagnosis",
        request,
      },
      async (requestId) => {
        const data = await runAiOperation(
          {
            ownerId: user.id,
            feature: "seeker_resume_diagnosis",
            requestId,
            signal: request.signal,
          },
          () =>
            analyzeResumeWithDeepSeek({
              extractedText,
              signal: request.signal,
            }),
        );
        const recordId = await saveSeekerResumeDeepAnalysis({
          ownerId: user.id,
          resumeId: resume.resumeId,
          data,
        });
        return { data, recordId };
      },
    );
    const success: ResumeAiSuccessBody = {
      ok: true,
      data,
      recordId,
      createdAt: new Date().toISOString(),
    };
    return NextResponse.json(success, { status: 200, headers: noStoreHeaders });
  } catch (error) {
    const handled = resumeAiErrorResponse(error);
    if (handled) return handled;
    return handleApiError(error, {
      logLabel: "Seeker resume diagnosis error",
      fallbackCode: "AI_ANALYSIS_FAILED",
      fallbackMessage: "AI 简历诊断失败，请稍后重试。",
    });
  }
}
