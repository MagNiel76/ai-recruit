import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { writeAuditLog } from "@/lib/server/audit";
import { ApiError, handleApiError } from "@/lib/server/http";
import { confirmMfaEnrollment } from "@/lib/server/mfa";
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
      `mfa-enable:${user.id}`,
      10,
      10 * 60_000,
      "MFA 验证请求过于频繁，",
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
    const code = (body as Record<string, unknown>).code;
    const result = await confirmMfaEnrollment(user.id, code);
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "admin.mfa_enable",
      targetType: "user",
      targetId: user.id,
      metadata: { recoveryCodesIssued: result.recoveryCodes.length },
    });
    return NextResponse.json(
      { ok: true, data: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "MFA enable error",
      fallbackMessage: "MFA 启用失败，请稍后重试。",
    });
  }
}
