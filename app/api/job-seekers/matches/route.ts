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
  MatchingServiceError,
  evaluateResumeJobMatch,
} from "@/lib/server/matching";
import {
  createSeekerMatch,
  getSeekerResumeForAi,
  listSeekerMatches,
} from "@/lib/server/seeker-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isUuid(value: unknown): value is string {
  return isValidUuid(value);
}

export async function GET(request: Request) {
  try {
    const user = await requireApiUser("seeker");
    const { limit, offset } = readLimitOffset(request, {
      limit: 10,
      maxLimit: 50,
    });
    const matches = await listSeekerMatches(
      user.id,
      limit,
      offset,
    );
    return NextResponse.json(
      { ok: true, data: matches },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Seeker matches list error",
      fallbackMessage: "岗位匹配记录加载失败，请稍后重试。",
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
      throw new ApiError("INVALID_REQUEST", "请选择要匹配的简历。", 400);
    }
    const targetTitle =
      typeof record.targetTitle === "string" ? record.targetTitle.trim() : "";
    const targetDescription =
      typeof record.targetDescription === "string"
        ? record.targetDescription.trim()
        : "";
    if (!targetTitle) {
      throw new ApiError("INVALID_REQUEST", "请输入目标岗位名称。", 400);
    }
    if (targetTitle.length > 120) {
      throw new ApiError(
        "INVALID_REQUEST",
        "目标岗位名称不能超过 120 个字符。",
        400,
      );
    }
    if (
      targetDescription.length < 80 ||
      targetDescription.length > 15_000
    ) {
      throw new ApiError(
        "INVALID_REQUEST",
        "目标岗位描述需在 80 到 15,000 个字符之间，才能逐项核对证据。",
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
    const match = await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "seeker_match",
        request,
      },
      async (requestId) => {
        const evaluation = await runAiOperation(
          {
            ownerId: user.id,
            feature: "seeker_match",
            requestId,
            signal: request.signal,
          },
          () =>
            evaluateResumeJobMatch({
              resumeText: resume.extractedText,
              jobDescription: targetDescription,
              targetTitle,
              signal: request.signal,
            }),
        );
        return createSeekerMatch({
          ownerId: user.id,
          resumeId: resume.resumeId,
          targetTitle,
          targetDescription,
          evaluation,
        });
      },
    );
    return NextResponse.json(
      { ok: true, data: match },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof MatchingServiceError) {
      return errorResponse(
        error.code === "INVALID_INPUT"
          ? "INVALID_REQUEST"
          : error.code === "INCOMPLETE_OUTPUT"
            ? "AI_INCOMPLETE_RESPONSE"
            : "AI_INVALID_RESPONSE",
        error.code === "INVALID_INPUT"
          ? error.message
          : error.code === "INCOMPLETE_OUTPUT"
            ? "岗位匹配分析未完整生成，未保存结果。请稍后重试。"
            : "AI 返回的匹配分析结构或证据不符合要求，未保存结果。请重新匹配。",
        error.code === "INVALID_INPUT" ? 400 : 502,
      );
    }
    if (error instanceof DeepSeekError) {
      console.error(
        "Seeker matching DeepSeek error:",
        error.code,
        error.status ?? "no-status",
      );
      const mapped = mapDeepSeekError(error);
      return errorResponse(mapped.code, mapped.message, mapped.status);
    }
    return handleApiError(error, {
      logLabel: "Seeker matching error",
      fallbackMessage: "岗位匹配失败，请稍后重试。",
    });
  }
}
