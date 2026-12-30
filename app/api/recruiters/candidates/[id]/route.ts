import { NextResponse } from "next/server";

import {
  CANDIDATE_STAGE_OPTIONS,
  type CandidateStage,
} from "@/lib/recruiters/types";
import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import { assertSameOrigin } from "@/lib/server/request-security";
import {
  deleteRecruiterCandidate,
  getRecruiterCandidate,
  updateRecruiterCandidate,
} from "@/lib/server/recruiter-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function isValidStage(value: unknown): value is CandidateStage {
  return CANDIDATE_STAGE_OPTIONS.some((option) => option.value === value);
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireApiUser("recruiter");
    const { id } = await context.params;
    const candidate = await getRecruiterCandidate(user.id, id);
    if (!candidate) {
      throw new ApiError(
        "CANDIDATE_NOT_FOUND",
        "候选人不存在或当前账号无权访问。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true, data: candidate },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter candidate detail error",
      fallbackMessage: "候选人详情加载失败，请稍后重试。",
    });
  }
}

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
    const patch: { isFavorite?: boolean; stage?: CandidateStage } = {};
    if ("isFavorite" in record) {
      if (typeof record.isFavorite !== "boolean") {
        throw new ApiError(
          "INVALID_REQUEST",
          "收藏状态必须是布尔值。",
          400,
        );
      }
      patch.isFavorite = record.isFavorite;
    }
    if ("stage" in record) {
      if (!isValidStage(record.stage)) {
        throw new ApiError(
          "INVALID_REQUEST",
          "候选人阶段无效。",
          400,
        );
      }
      patch.stage = record.stage;
    }
    if (Object.keys(patch).length === 0) {
      throw new ApiError(
        "INVALID_REQUEST",
        "没有可更新的候选人字段。",
        400,
      );
    }

    const updated = await updateRecruiterCandidate(user.id, id, patch);
    if (!updated) {
      throw new ApiError(
        "CANDIDATE_NOT_FOUND",
        "候选人不存在或当前账号无权修改。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter candidate update error",
      fallbackMessage: "候选人更新失败，请稍后重试。",
    });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("recruiter");
    const { id } = await context.params;
    const deleted = await deleteRecruiterCandidate(user.id, id);
    if (!deleted) {
      throw new ApiError(
        "CANDIDATE_NOT_FOUND",
        "候选人不存在或当前账号无权删除。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter candidate delete error",
      fallbackMessage: "候选人删除失败，请稍后重试。",
    });
  }
}
