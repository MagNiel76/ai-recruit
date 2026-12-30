import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import {
  getRecruiterCandidate,
  listCandidateDeepAnalyses,
} from "@/lib/server/recruiter-data";
import { readLimitOffset } from "@/lib/server/pagination";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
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
    const { limit, offset } = readLimitOffset(request, {
      limit: 20,
      maxLimit: 30,
    });
    const history = await listCandidateDeepAnalyses(
      user.id,
      id,
      limit,
      offset,
    );
    return NextResponse.json(
      { ok: true, data: history },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Candidate analysis history error",
      fallbackMessage: "历史 AI 分析加载失败，请稍后重试。",
    });
  }
}
