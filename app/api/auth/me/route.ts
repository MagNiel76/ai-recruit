import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/server/auth";
import { errorResponse, handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return errorResponse(
        "UNAUTHENTICATED",
        "当前尚未登录。",
        401,
      );
    }
    return NextResponse.json(
      { ok: true, user },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Auth me error",
      fallbackMessage: "暂时无法读取登录状态。",
    });
  }
}
