import { NextResponse } from "next/server";

import { DeepSeekError } from "@/lib/server/deepseek";
import {
  ApiError,
  errorResponse,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import { mapDeepSeekError } from "@/lib/server/ai-http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { getRecruiterJob } from "@/lib/server/job-data";
import {
  MatchingServiceError,
  evaluateResumeJobMatch,
} from "@/lib/server/matching";
import {
  createRecruiterMatch,
  listRecruiterMatches,
} from "@/lib/server/match-data";
import { getCandidateResumeForAnalysis } from "@/lib/server/recruiter-data";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import { readLimitOffset } from "@/lib/server/pagination";
import { isValidUuid } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function readUuid(value: unknown, label: string) {
  if (!isValidUuid(value)) {
    throw new ApiError("INVALID_REQUEST", `${label}无效。`, 400);
  }
  return value;
}

export async function GET(request: Request) {
  try {
    const user = await requireApiUser("recruiter");
    const { limit, offset } = readLimitOffset(request, {
      limit: 12,
      maxLimit: 50,
    });
    const matches = await listRecruiterMatches(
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
      logLabel: "Recruiter matches list error",
      fallbackMessage: "匹配记录加载失败，请稍后重试。",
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
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
    }
    const record = body as Record<string, unknown>;
    const candidateId = readUuid(record.candidateId, "候选人编号");
    const jobId = readUuid(record.jobId, "岗位编号");

    const candidate = await getCandidateResumeForAnalysis(
      user.id,
      candidateId,
    );
    if (!candidate) {
      throw new ApiError(
        "CANDIDATE_NOT_FOUND",
        "候选人不存在或当前账号无权访问。",
        404,
      );
    }
    const job = await getRecruiterJob(user.id, jobId);
    if (!job) {
      throw new ApiError(
        "JOB_NOT_FOUND",
        "岗位不存在或当前账号无权访问。",
        404,
      );
    }

    const match = await withAiCharge(
      {
        userId: user.id,
        role: "recruiter",
        feature: "recruiter_match",
        request,
      },
      async (requestId) => {
        const evaluation = await runAiOperation(
          {
            ownerId: user.id,
            feature: "recruiter_match",
            requestId,
            signal: request.signal,
          },
          () =>
            evaluateResumeJobMatch({
              resumeText: candidate.extractedText,
              jobDescription: job.rawDescription,
              targetTitle: job.title,
              structuredJobProfile: job.structuredProfile,
              signal: request.signal,
            }),
        );
        return createRecruiterMatch({
          ownerId: user.id,
          candidateId,
          resumeId: candidate.resumeId,
          jobId,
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
            ? "人岗匹配分析未完整生成，未保存结果。请稍后重试。"
            : "AI 返回的匹配分析结构或证据不符合要求，未保存结果。请重新匹配。",
        error.code === "INVALID_INPUT" ? 400 : 502,
      );
    }
    if (error instanceof DeepSeekError) {
      console.error(
        "Matching DeepSeek error:",
        error.code,
        error.status ?? "no-status",
      );
      const mapped = mapDeepSeekError(error);
      return errorResponse(mapped.code, mapped.message, mapped.status);
    }
    return handleApiError(error, {
      logLabel: "Recruiter matching error",
      fallbackMessage: "人岗匹配失败，请稍后重试。",
    });
  }
}
