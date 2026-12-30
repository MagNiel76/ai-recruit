import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import { deleteRecruiterMatch } from "@/lib/server/match-data";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("recruiter");
    await enforceRateLimit(
      `mutation:${user.id}`,
      60,
      60_000,
      "操作过于频繁，",
    );
    const { id } = await context.params;
    const deleted = await deleteRecruiterMatch(user.id, id);
    if (!deleted) {
      throw new ApiError(
        "MATCH_NOT_FOUND",
        "匹配记录不存在或当前账号无权删除。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter match delete error",
      fallbackMessage: "匹配记录删除失败，请稍后重试。",
    });
  }
}
