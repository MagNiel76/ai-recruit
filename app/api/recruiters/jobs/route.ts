import { NextResponse } from "next/server";

import type { RecruiterJobResponse } from "@/lib/recruiters/types";
import { DeepSeekError } from "@/lib/server/deepseek";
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
import {
  JdAnalysisServiceError,
  analyzeJobDescription,
} from "@/lib/server/jd-analysis";
import {
  createRecruiterJob,
  listRecruiterJobs,
} from "@/lib/server/job-data";
import { mapDeepSeekError } from "@/lib/server/ai-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import { parseJobInput } from "@/lib/server/job-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser("recruiter");
    const jobs = await listRecruiterJobs(user.id);
    return NextResponse.json(
      { ok: true, data: jobs },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter jobs list error",
      fallbackMessage: "岗位列表加载失败，请稍后重试。",
    });
  }
}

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
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    const input = parseJobInput(body, user.company);
    const job = await withAiCharge(
      {
        userId: user.id,
        role: "recruiter",
        feature: "jd_analysis",
        request,
      },
      async (requestId) => {
        const analysisData = await runAiOperation(
          {
            ownerId: user.id,
            feature: "jd_analysis",
            requestId,
            signal: request.signal,
          },
          () =>
            analyzeJobDescription({
              rawDescription: input.rawDescription,
              signal: request.signal,
            }),
        );
        return createRecruiterJob({
          ownerId: user.id,
          input,
          analysisData,
        });
      },
    );
    const response: RecruiterJobResponse = { ok: true, data: job };
    return NextResponse.json(response, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof JdAnalysisServiceError) {
      if (error.code === "INVALID_INPUT") {
        return errorResponse("INVALID_REQUEST", error.message, 400);
      }
      return errorResponse(
        error.code === "INCOMPLETE_OUTPUT"
          ? "AI_INCOMPLETE_RESPONSE"
          : "AI_INVALID_RESPONSE",
        error.code === "INCOMPLETE_OUTPUT"
          ? "JD 分析未完整生成，未保存该岗位。请重新分析。"
          : "AI 返回的 JD 分析结构不符合要求，未保存该岗位。请重新分析。",
        502,
      );
    }
    if (error instanceof DeepSeekError) {
      console.error(
        "JD analysis DeepSeek error:",
        error.code,
        error.status ?? "no-status",
      );
      const mapped = mapDeepSeekError(error);
      return errorResponse(mapped.code, mapped.message, mapped.status);
    }
    return handleApiError(error, {
      logLabel: "Recruiter job create error",
      fallbackMessage: "岗位分析或保存失败，请稍后重试。",
    });
  }
}
