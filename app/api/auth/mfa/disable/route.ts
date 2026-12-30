import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { writeAuditLog } from "@/lib/server/audit";
import { ApiError, handleApiError } from "@/lib/server/http";
import { disableMfa } from "@/lib/server/mfa";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser();
    await enforceRateLimit(
      `mfa-disable:${user.id}`,
      5,
      10 * 60_000,
      "MFA 关闭请求过于频繁，",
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
    const password = typeof record.password === "string" ? record.password : "";
    await disableMfa(user.id, password, record.code);
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "admin.mfa_disable",
      targetType: "user",
      targetId: user.id,
    });
    return NextResponse.json(
      { ok: true, data: { enabled: false } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "MFA disable error",
      fallbackMessage: "MFA 关闭失败，请稍后重试。",
    });
  }
}
