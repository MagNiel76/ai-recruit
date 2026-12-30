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
import { summarizeInterview } from "@/lib/server/interview";
import { interviewAiErrorResponse } from "@/lib/server/interview-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import {
  getInterviewSession,
  saveInterviewSummary,
} from "@/lib/server/interview-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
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
    const { id } = await context.params;
    const session = await getInterviewSession(user.id, id);
    if (!session) {
      throw new ApiError(
        "INTERVIEW_NOT_FOUND",
        "模拟面试不存在或当前账号无权访问。",
        404,
      );
    }
    if (session.status === "completed" && session.summary) {
      return NextResponse.json(
        { ok: true, data: session },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (session.status !== "active") {
      throw new ApiError(
        "INTERVIEW_NOT_ACTIVE",
        "该模拟面试已经结束，请开始新的面试。",
        409,
      );
    }
    if (session.answers.length !== session.questions.length) {
      throw new ApiError(
        "INTERVIEW_INCOMPLETE",
        "请先完成全部 5 道问题，再生成面试总结。",
        409,
      );
    }
    const saved = await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "interview_summary",
        request,
      },
      async (requestId) => {
        const result = await runAiOperation(
          {
            ownerId: user.id,
            feature: "interview_summary",
            requestId,
            signal: request.signal,
          },
          () =>
            summarizeInterview({
              targetRole: session.targetRole,
              jobDescription: session.jobDescription,
              questions: session.questions,
              answers: session.answers,
              signal: request.signal,
            }),
        );
        const saved = await saveInterviewSummary({
          ownerId: user.id,
          sessionId: session.id,
          summary: result.summary,
          usageDelta: result.meta.usage,
        });
        if (saved.status === "not_found") {
          throw new ApiError(
            "INTERVIEW_NOT_FOUND",
            "模拟面试不存在或当前账号无权访问。",
            404,
          );
        }
        if (saved.status !== "ok") {
          throw new ApiError(
            "INTERVIEW_CONFLICT",
            "面试状态已变化，请刷新页面后重试。",
            409,
          );
        }
        return saved;
      },
    );
    return NextResponse.json(
      { ok: true, data: saved.session },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const handled = interviewAiErrorResponse(error);
    if (handled) return handled;
    return handleApiError(error, {
      logLabel: "Interview summary error",
      fallbackMessage: "生成面试总结失败，请稍后重试。",
    });
  }
}
