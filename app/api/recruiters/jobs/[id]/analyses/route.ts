import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import { getRecruiterJob, listJdAnalyses } from "@/lib/server/job-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireApiUser("recruiter");
    const { id } = await context.params;
    const job = await getRecruiterJob(user.id, id);
    if (!job) {
      throw new ApiError(
        "JOB_NOT_FOUND",
        "岗位不存在或当前账号无权访问。",
        404,
      );
    }
    const limitParam = new URL(request.url).searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : 10;
    const history = await listJdAnalyses(
      user.id,
      id,
      Number.isFinite(limit) ? limit : 10,
    );
    return NextResponse.json(
      { ok: true, data: history },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Job analysis history error",
      fallbackMessage: "历史 JD 分析加载失败，请稍后重试。",
    });
  }
}
