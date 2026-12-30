import { NextResponse } from "next/server";
import {
  RESUME_AI_MAX_RESUME_CHARS,
  RESUME_AI_MIN_RESUME_CHARS,
  type ResumeAiSuccessBody,
} from "@/lib/resume-ai/types";
import { analyzeResumeWithDeepSeek } from "@/lib/server/resume-ai";
import { resumeAiErrorResponse } from "@/lib/server/resume-ai-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import { isValidUuid } from "@/lib/server/validation";
import {
  getCandidateResumeForAnalysis,
  saveResumeDeepAnalysis,
} from "@/lib/server/recruiter-data";
import {
  errorResponse,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStoreHeaders = {
  "Cache-Control": "no-store",
};

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("recruiter");
    requireAiAccess(user);
    await enforceRateLimit(
      `ai:${user.id}`,
      40,
      10 * 60_000,
      "AI 请求过于频繁，",
    );

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("application/json")) {
      return errorResponse(
        "INVALID_REQUEST",
        "AI 分析请求格式不正确，请重新点击页面上的分析按钮。",
        415,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "INVALID_REQUEST",
        "AI 分析请求内容无法读取，请重新点击页面上的分析按钮。",
        400,
      );
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return errorResponse(
        "INVALID_REQUEST",
        "AI 分析请求内容格式不正确，请重新点击页面上的分析按钮。",
        400,
      );
    }

    const candidateId = (body as Record<string, unknown>).candidateId;
    if (
      !isValidUuid(candidateId)
    ) {
      return errorResponse(
        "INVALID_REQUEST",
        "候选人编号无效，请重新加载候选人后再试。",
        400,
      );
    }

    const candidate = await getCandidateResumeForAnalysis(
      user.id,
      candidateId,
    );
    if (!candidate) {
      return errorResponse(
        "CANDIDATE_NOT_FOUND",
        "候选人不存在或当前账号无权访问。",
        404,
      );
    }

    const extractedText = candidate.extractedText.trim();
    if (extractedText.length < RESUME_AI_MIN_RESUME_CHARS) {
      return errorResponse(
        "RESUME_TEXT_TOO_SHORT",
        "可分析的简历文字过少，请确认文件内容完整后重新解析。",
        400,
      );
    }
    if (extractedText.length > RESUME_AI_MAX_RESUME_CHARS) {
      return errorResponse(
        "RESUME_TEXT_TOO_LONG",
        `简历文字超过 ${RESUME_AI_MAX_RESUME_CHARS.toLocaleString("zh-CN")} 个字符，无法进行 AI 分析，请精简后重新上传。`,
        413,
      );
    }

    const { data, recordId } = await withAiCharge(
      {
        userId: user.id,
        role: "recruiter",
        feature: "recruiter_resume_analysis",
        request,
      },
      async (requestId) => {
        const data = await runAiOperation(
          {
            ownerId: user.id,
            feature: "recruiter_resume_analysis",
            requestId,
            signal: request.signal,
          },
          () =>
            analyzeResumeWithDeepSeek({
              extractedText,
              signal: request.signal,
            }),
        );
        const recordId = await saveResumeDeepAnalysis({
          ownerId: user.id,
          candidateId: candidate.candidateId,
          resumeId: candidate.resumeId,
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

    return NextResponse.json(success, {
      status: 200,
      headers: noStoreHeaders,
    });
  } catch (error) {
    const handled = resumeAiErrorResponse(error);
    if (handled) return handled;

    return handleApiError(error, {
      logLabel: "Resume AI API error",
      fallbackCode: "AI_ANALYSIS_FAILED",
      fallbackMessage: "AI 分析失败，请稍后重新分析。",
    });
  }
}
