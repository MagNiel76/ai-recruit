import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { adminAdjustCredits } from "@/lib/server/commercial";
import {
  ApiError,
  handleApiError,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { isValidUuid } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser(["owner", "admin"], {
      requireMfa: true,
    });
    await enforceRateLimit(
      `ops-credit:${user.id}`,
      60,
      10 * 60_000,
      "操作过于频繁，",
    );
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
    const userId = typeof record.userId === "string" ? record.userId : "";
    if (!isValidUuid(userId)) {
      throw new ApiError("INVALID_REQUEST", "用户编号无效。", 400);
    }
    const points = typeof record.points === "number" ? record.points : NaN;
    const reason =
      typeof record.reason === "string" ? record.reason.trim() : "";
    await adminAdjustCredits({
      userId,
      points,
      reason,
      actorId: user.id,
      actorRole: membership.role,
    });
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops credits adjust error",
      fallbackMessage: "点数调整失败，请稍后重试。",
    });
  }
}
