import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import { assertSameOrigin } from "@/lib/server/request-security";
import {
  deleteSeekerResume,
  getSeekerResume,
} from "@/lib/server/seeker-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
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
    return NextResponse.json(
      { ok: true, data: resume },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Seeker resume detail error",
      fallbackMessage: "简历加载失败，请稍后重试。",
    });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("seeker");
    const { id } = await context.params;
    const deleted = await deleteSeekerResume(user.id, id);
    if (!deleted) {
      throw new ApiError(
        "RESUME_NOT_FOUND",
        "简历不存在或当前账号无权删除。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Seeker resume delete error",
      fallbackMessage: "简历删除失败，请稍后重试。",
    });
  }
}
