import { NextResponse } from "next/server";

import { DeepSeekError } from "@/lib/server/deepseek";
import {
  ApiError,
  errorResponse,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import { mapDeepSeekError } from "@/lib/server/ai-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import { readLimitOffset } from "@/lib/server/pagination";
import { isValidUuid } from "@/lib/server/validation";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import {
  ResumeOptimizerServiceError,
  optimizeResumeText,
} from "@/lib/server/resume-optimizer";
import {
  getLatestResumeOptimization,
  getSeekerResumeForAi,
  listResumeOptimizations,
  saveResumeOptimization,
} from "@/lib/server/seeker-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isUuid(value: unknown): value is string {
  return isValidUuid(value);
}

export async function GET(request: Request) {
  try {
    const user = await requireApiUser("seeker");
    const resumeId = new URL(request.url).searchParams.get("resumeId");
    const { limit, offset } = readLimitOffset(request, {
      limit: 20,
      maxLimit: 30,
    });
    if (!isUuid(resumeId)) {
      throw new ApiError("INVALID_REQUEST", "简历编号无效。", 400);
    }
    const resume = await getSeekerResumeForAi(user.id, resumeId);
    if (!resume) {
      throw new ApiError(
        "RESUME_NOT_FOUND",
        "简历不存在或当前账号无权访问。",
        404,
      );
    }
    const [latest, history] = await Promise.all([
      getLatestResumeOptimization(user.id, resumeId),
      listResumeOptimizations(user.id, resumeId, limit, offset),
    ]);
    return NextResponse.json(
      { ok: true, data: latest, history },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Resume optimizer latest error",
      fallbackMessage: "历史优化结果加载失败，请稍后重试。",
    });
  }
}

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
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
    }
    const record = body as Record<string, unknown>;
    if (!isUuid(record.resumeId)) {
      throw new ApiError("INVALID_REQUEST", "请选择要优化的简历。", 400);
    }
    const targetRole =
      typeof record.targetRole === "string" ? record.targetRole.trim() : "";
    const targetDescription =
      typeof record.targetDescription === "string"
        ? record.targetDescription.trim()
        : "";
    if (targetRole.length > 120) {
      throw new ApiError(
        "INVALID_REQUEST",
        "目标岗位名称不能超过 120 个字符。",
        400,
      );
    }
    if (targetDescription.length > 15_000) {
      throw new ApiError(
        "INVALID_REQUEST",
        "目标岗位描述不能超过 15,000 个字符。",
        400,
      );
    }

    const resume = await getSeekerResumeForAi(user.id, record.resumeId);
    if (!resume) {
      throw new ApiError(
        "RESUME_NOT_FOUND",
        "简历不存在或当前账号无权访问。",
        404,
      );
    }
    const { data, recordId } = await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "resume_optimization",
        request,
      },
      async (requestId) => {
        const data = await runAiOperation(
          {
            ownerId: user.id,
            feature: "resume_optimization",
            requestId,
            signal: request.signal,
          },
          () =>
            optimizeResumeText({
              resumeText: resume.extractedText,
              targetRole: targetRole || undefined,
              targetDescription: targetDescription || undefined,
              signal: request.signal,
            }),
        );
        const recordId = await saveResumeOptimization({
          ownerId: user.id,
          resumeId: resume.resumeId,
          data,
        });
        return { data, recordId };
      },
    );
    return NextResponse.json(
      { ok: true, data, recordId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ResumeOptimizerServiceError) {
      return errorResponse(
        error.code === "INVALID_INPUT"
          ? "INVALID_REQUEST"
          : error.code === "INCOMPLETE_OUTPUT"
            ? "AI_INCOMPLETE_RESPONSE"
            : "AI_INVALID_RESPONSE",
        error.code === "INVALID_INPUT"
          ? error.message
          : error.code === "INCOMPLETE_OUTPUT"
            ? "AI 简历优化未完整生成，未保存结果。请重新尝试。"
            : "AI 返回的简历优化结果不符合“不新增事实”或结构要求，未保存或展示。请重新尝试。",
        error.code === "INVALID_INPUT" ? 400 : 502,
      );
    }
    if (error instanceof DeepSeekError) {
      console.error(
        "Resume optimizer DeepSeek error:",
        error.code,
        error.status ?? "no-status",
      );
      const mapped = mapDeepSeekError(error);
      return errorResponse(mapped.code, mapped.message, mapped.status);
    }
    return handleApiError(error, {
      logLabel: "Resume optimizer error",
      fallbackMessage: "AI 简历优化失败，请稍后重试。",
    });
  }
}
