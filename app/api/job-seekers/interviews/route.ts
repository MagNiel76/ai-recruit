import { NextResponse } from "next/server";

import {
  ApiError,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import {
  generateInterviewQuestions,
} from "@/lib/server/interview";
import { interviewAiErrorResponse } from "@/lib/server/interview-http";
import {
  createInterviewSession,
  listInterviewSessions,
} from "@/lib/server/interview-data";
import { getSeekerResumeForAi } from "@/lib/server/seeker-data";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import { recordProductEvent } from "@/lib/server/events";
import { readLimitOffset } from "@/lib/server/pagination";
import { isValidUuid } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isUuid(value: unknown): value is string {
  return isValidUuid(value);
}

export async function GET(request: Request) {
  try {
    const user = await requireApiUser("seeker");
    const { limit, offset } = readLimitOffset(request, {
      limit: 6,
      maxLimit: 30,
    });
    const sessions = await listInterviewSessions(
      user.id,
      limit,
      offset,
    );
    return NextResponse.json(
      { ok: true, data: sessions },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Interview sessions list error",
      fallbackMessage: "模拟面试记录加载失败，请稍后重试。",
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
    const targetRole =
      typeof record.targetRole === "string" ? record.targetRole.trim() : "";
    if (!targetRole || targetRole.length > 120) {
      throw new ApiError(
        "INVALID_REQUEST",
        "请输入 1 到 120 个字符的目标岗位名称。",
        400,
      );
    }
    const rawJobDescription =
      typeof record.jobDescription === "string"
        ? record.jobDescription.trim()
        : "";
    if (rawJobDescription.length > 15_000) {
      throw new ApiError(
        "INVALID_REQUEST",
        "岗位描述不能超过 15,000 个字符。",
        400,
      );
    }
    let resumeId: string | null = null;
    let resumeText: string | null = null;
    if (record.resumeId !== undefined && record.resumeId !== null && record.resumeId !== "") {
      if (!isUuid(record.resumeId)) {
        throw new ApiError("INVALID_REQUEST", "简历编号无效。", 400);
      }
      const resume = await getSeekerResumeForAi(user.id, record.resumeId);
      if (!resume) {
        throw new ApiError(
          "RESUME_NOT_FOUND",
          "简历不存在或当前账号无权访问。",
          404,
        );
      }
      resumeId = resume.resumeId;
      resumeText = resume.extractedText;
    }

    const session = await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "interview_questions",
        request,
      },
      async (requestId) => {
        const questionsData = await runAiOperation(
          {
            ownerId: user.id,
            feature: "interview_questions",
            requestId,
            signal: request.signal,
          },
          () =>
            generateInterviewQuestions({
              targetRole,
              jobDescription: rawJobDescription || null,
              resumeText,
              signal: request.signal,
            }),
        );
        return createInterviewSession({
          ownerId: user.id,
          resumeId,
          targetRole,
          jobDescription: rawJobDescription || null,
          questionsData,
        });
      },
    );
    await recordProductEvent("interview_started", {
      userId: user.id,
      role: "seeker",
      properties: { questionCount: session.questions?.length ?? 0 },
    });
    return NextResponse.json(
      { ok: true, data: session },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const handled = interviewAiErrorResponse(error);
    if (handled) return handled;
    return handleApiError(error, {
      logLabel: "Interview start error",
      fallbackMessage: "生成面试问题失败，请稍后重试。",
    });
  }
}
