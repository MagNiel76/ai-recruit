import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import {
  getSeekerResume,
  listSeekerResumeDeepAnalyses,
} from "@/lib/server/seeker-data";
import { readLimitOffset } from "@/lib/server/pagination";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireApiUser("seeker");
    const { id } = await context.params;
    const resume = await getSeekerResume(user.id, id);
    if (!resume) {
      throw new ApiError(
        "RESUME_NOT_FOUND",
        "简历不存在或当前账号无权访问。",
        404,
      );
    }
    const { limit, offset } = readLimitOffset(request, {
      limit: 20,
      maxLimit: 30,
    });
    const history = await listSeekerResumeDeepAnalyses(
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
      logLabel: "Seeker resume diagnosis history error",
      fallbackMessage: "简历诊断历史加载失败，请稍后重试。",
    });
  }
}
