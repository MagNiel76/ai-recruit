import { NextResponse } from "next/server";

import { DeepSeekError } from "@/lib/server/deepseek";
import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { isValidUuid } from "@/lib/server/validation";
import { mapDeepSeekError } from "@/lib/server/ai-http";
import { runAiOperation } from "@/lib/server/ai-telemetry";
import { requireAiAccess } from "@/lib/server/ai-access";
import { withAiCharge } from "@/lib/server/commercial";
import {
  JdAnalysisServiceError,
  analyzeJobDescription,
} from "@/lib/server/jd-analysis";
import { parseJobInput } from "@/lib/server/job-input";
import {
  deleteRecruiterJob,
  getRecruiterJob,
  updateRecruiterJobWithAnalysis,
  updateRecruiterJobStatus,
} from "@/lib/server/job-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("recruiter");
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
    const record = body as Record<string, unknown>;
    if (!isValidUuid(id)) {
      throw new ApiError("INVALID_REQUEST", "岗位编号无效。", 400);
    }
    if (record.action === "edit") {
      requireAiAccess(user);
      await enforceRateLimit(
        `ai:${user.id}`,
        40,
        10 * 60_000,
        "AI 请求过于频繁，",
      );
      const input = parseJobInput(record, user.company);
      const existing = await getRecruiterJob(user.id, id);
      if (!existing) {
        throw new ApiError("JOB_NOT_FOUND", "岗位不存在或当前账号无权修改。", 404);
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
                rawDescription: input.rawDescription,
                signal: request.signal,
              }),
          );
          const updated = await updateRecruiterJobWithAnalysis({
            ownerId: user.id,
            jobId: id,
            input,
            analysisData,
          });
          if (!updated) {
            throw new ApiError(
              "JOB_NOT_FOUND",
              "岗位不存在或当前账号无权修改。",
              404,
            );
          }
          return updated;
        },
      );
      return NextResponse.json(
        { ok: true, data: job },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const status = record.status;
    if (status !== "open" && status !== "closed") {
      throw new ApiError("INVALID_REQUEST", "岗位状态无效。", 400);
    }
    const updated = await updateRecruiterJobStatus(user.id, id, status);
    if (!updated) {
      throw new ApiError("JOB_NOT_FOUND", "岗位不存在或当前账号无权修改。", 404);
    }
    const job = await getRecruiterJob(user.id, id);
    return NextResponse.json(
      { ok: true, data: job },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof JdAnalysisServiceError) {
      return handleApiError(
        new ApiError(
          error.code === "INVALID_INPUT"
            ? "INVALID_REQUEST"
            : error.code === "INCOMPLETE_OUTPUT"
              ? "AI_INCOMPLETE_RESPONSE"
              : "AI_INVALID_RESPONSE",
          error.code === "INVALID_INPUT"
            ? error.message
            : error.code === "INCOMPLETE_OUTPUT"
              ? "AI 岗位分析未完整生成，已保留原岗位内容。请稍后重试。"
              : "AI 返回的 JD 分析结构不符合要求，已保留原岗位内容。请稍后重试。",
          error.code === "INVALID_INPUT" ? 400 : 502,
        ),
        { logLabel: "Recruiter job edit analysis error" },
      );
    }
    if (error instanceof DeepSeekError) {
      console.error(
        "Recruiter job edit DeepSeek error:",
        error.code,
        error.status ?? "no-status",
      );
      const mapped = mapDeepSeekError(error);
      return handleApiError(
        new ApiError(mapped.code, mapped.message, mapped.status),
        { logLabel: "Recruiter job edit DeepSeek error" },
      );
    }
    return handleApiError(error, {
      logLabel: "Recruiter job update error",
      fallbackMessage: "岗位状态更新失败，请稍后重试。",
    });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("recruiter");
    const { id } = await context.params;
    const deleted = await deleteRecruiterJob(user.id, id);
    if (!deleted) {
      throw new ApiError("JOB_NOT_FOUND", "岗位不存在或当前账号无权删除。", 404);
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter job delete error",
      fallbackMessage: "岗位删除失败，请稍后重试。",
    });
  }
}
