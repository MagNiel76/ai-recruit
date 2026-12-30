import { NextResponse } from "next/server";

import { DeepSeekError } from "@/lib/server/deepseek";
import { ApiError, errorResponse, handleApiError, requireApiUser } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import {
  JdAnalysisServiceError,
  analyzeJobDescription,
} from "@/lib/server/jd-analysis";
import { getRecruiterJob, saveJobReanalysis } from "@/lib/server/job-data";
import { mapDeepSeekError } from "@/lib/server/ai-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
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
    const { id } = await context.params;
    const existing = await getRecruiterJob(user.id, id);
    if (!existing) {
      throw new ApiError("JOB_NOT_FOUND", "岗位不存在或当前账号无权访问。", 404);
    }
    const job = await withAiCharge(
      {
        userId: user.id,
        role: "recruiter",
        feature: "jd_reanalysis",
        request,
      },
      async (requestId) => {
        const analysisData = await runAiOperation(
          {
            ownerId: user.id,
            feature: "jd_reanalysis",
            requestId,
            signal: request.signal,
          },
          () =>
            analyzeJobDescription({
              rawDescription: existing.rawDescription,
              signal: request.signal,
            }),
        );
        const savedJob = await saveJobReanalysis({
          ownerId: user.id,
          jobId: id,
          analysisData,
        });
        if (!savedJob) {
          throw new ApiError("JOB_NOT_FOUND", "岗位不存在或当前账号无权访问。", 404);
        }
        return savedJob;
      },
    );
    return NextResponse.json(
      { ok: true, data: job },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof JdAnalysisServiceError) {
      const status = error.code === "INVALID_INPUT" ? 400 : 502;
      return errorResponse(
        error.code === "INVALID_INPUT"
          ? "INVALID_REQUEST"
          : error.code === "INCOMPLETE_OUTPUT"
            ? "AI_INCOMPLETE_RESPONSE"
            : "AI_INVALID_RESPONSE",
        error.code === "INVALID_INPUT"
          ? error.message
          : error.code === "INCOMPLETE_OUTPUT"
            ? "JD 重新分析未完整生成，已保留原画像。请稍后重试。"
            : "AI 返回的 JD 分析结构不符合要求，已保留原画像。请稍后重试。",
        status,
      );
    }
    if (error instanceof DeepSeekError) {
      console.error(
        "JD reanalysis DeepSeek error:",
        error.code,
        error.status ?? "no-status",
      );
      const mapped = mapDeepSeekError(error);
      return errorResponse(mapped.code, mapped.message, mapped.status);
    }
    return handleApiError(error, {
      logLabel: "Recruiter job reanalysis error",
      fallbackMessage: "岗位重新分析失败，已保留原画像，请稍后重试。",
    });
  }
}
