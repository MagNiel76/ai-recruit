import { NextResponse } from "next/server";

import { resetPasswordWithToken } from "@/lib/server/account-trust";
import { ApiError, handleApiError } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
  getClientAddress,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(
      `auth:password-reset:${getClientAddress(request)}`,
      15,
      15 * 60_000,
      "密码重置请求过于频繁，",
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
    if (
      typeof record.token !== "string" ||
      typeof record.newPassword !== "string"
    ) {
      throw new ApiError("INVALID_REQUEST", "请填写新密码。", 400);
    }
    await resetPasswordWithToken({
      token: record.token,
      newPassword: record.newPassword,
    });
    return NextResponse.json(
      {
        ok: true,
        message: "密码已重置，所有设备需要重新登录。",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Password reset error",
      fallbackMessage: "密码重置失败，请重新申请重置链接。",
    });
  }
}
