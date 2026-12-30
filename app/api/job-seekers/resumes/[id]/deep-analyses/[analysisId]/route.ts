import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { deleteSeekerResumeDeepAnalysis } from "@/lib/server/seeker-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; analysisId: string }>;
};

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("seeker");
    await enforceRateLimit(
      `mutation:${user.id}`,
      60,
      60_000,
      "操作过于频繁，",
    );
    const { id, analysisId } = await context.params;
    const deleted = await deleteSeekerResumeDeepAnalysis(
      user.id,
      id,
      analysisId,
    );
    if (!deleted) {
      throw new ApiError(
        "ANALYSIS_NOT_FOUND",
        "历史简历诊断不存在或当前账号无权删除。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Seeker resume diagnosis delete error",
      fallbackMessage: "历史简历诊断删除失败，请稍后重试。",
    });
  }
}
