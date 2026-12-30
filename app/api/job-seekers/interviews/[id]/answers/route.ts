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
import { analyzeInterviewAnswer } from "@/lib/server/interview";
import { interviewAiErrorResponse } from "@/lib/server/interview-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import {
  appendInterviewAnswer,
  getInterviewSession,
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
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
    }
    const answer =
      typeof (body as Record<string, unknown>).answer === "string"
        ? ((body as Record<string, unknown>).answer as string).trim()
        : "";
    if (answer.length < 5 || answer.length > 5_000) {
      throw new ApiError(
        "INVALID_REQUEST",
        "回答长度需在 5 到 5,000 个字符之间。",
        400,
      );
    }

    const session = await getInterviewSession(user.id, id);
    if (!session) {
      throw new ApiError(
        "INTERVIEW_NOT_FOUND",
        "模拟面试不存在或当前账号无权访问。",
        404,
      );
    }
    if (session.status !== "active") {
      throw new ApiError(
        "INTERVIEW_NOT_ACTIVE",
        "该模拟面试已经结束，请开始新的面试。",
        409,
      );
    }
    const questionIndex = session.answers.length;
    if (questionIndex >= session.questions.length) {
      throw new ApiError(
        "ALL_QUESTIONS_ANSWERED",
        "所有问题都已作答，请生成面试总结。",
        409,
      );
    }
    const question = session.questions[questionIndex];
    const { answerRecord, appendedSession } = await withAiCharge(
      {
        userId: user.id,
        role: "seeker",
        feature: "interview_answer",
        request,
      },
      async (requestId) => {
        const analysis = await runAiOperation(
          {
            ownerId: user.id,
            feature: "interview_answer",
            requestId,
            signal: request.signal,
          },
          () =>
            analyzeInterviewAnswer({
              targetRole: session.targetRole,
              jobDescription: session.jobDescription,
              question,
              answer,
              signal: request.signal,
            }),
        );
        const answerRecord = {
          questionIndex,
          question: question.question,
          answer,
          feedback: analysis.feedback,
          model: analysis.meta.model,
          usage: analysis.meta.usage,
          answeredAt: new Date().toISOString(),
        };
        const appended = await appendInterviewAnswer({
          ownerId: user.id,
          sessionId: session.id,
          expectedIndex: questionIndex,
          answerRecord,
        });
        if (appended.status === "not_found") {
          throw new ApiError(
            "INTERVIEW_NOT_FOUND",
            "模拟面试不存在或当前账号无权访问。",
            404,
          );
        }
        if (appended.status !== "ok") {
          throw new ApiError(
            "INTERVIEW_CONFLICT",
            appended.status === "not_active"
              ? "该模拟面试已经结束。"
              : "该问题已提交或面试状态已变化，请刷新页面后继续。",
            409,
          );
        }
        return { answerRecord, appendedSession: appended.session };
      },
    );
    return NextResponse.json(
      { ok: true, data: { session: appendedSession, answer: answerRecord } },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const handled = interviewAiErrorResponse(error);
    if (handled) return handled;
    return handleApiError(error, {
      logLabel: "Interview answer error",
      fallbackMessage: "回答提交或分析失败，请稍后重试。",
    });
  }
}
