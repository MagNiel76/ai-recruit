import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import { deleteCandidateDeepAnalysis } from "@/lib/server/recruiter-data";
import { assertSameOrigin } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; analysisId: string }>;
};

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("recruiter");
    const { id, analysisId } = await context.params;
    const deleted = await deleteCandidateDeepAnalysis(
      user.id,
      id,
      analysisId,
    );
    if (!deleted) {
      throw new ApiError(
        "ANALYSIS_NOT_FOUND",
        "历史 AI 分析不存在或当前账号无权删除。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Candidate analysis delete error",
      fallbackMessage: "历史 AI 分析删除失败，请稍后重试。",
    });
  }
}
