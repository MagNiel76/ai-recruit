import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  SESSION_COOKIE_NAME,
  changePassword,
  hashSessionToken,
} from "@/lib/server/auth";
import {
  ApiError,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    await enforceRateLimit(
      `auth:password:${user.id}`,
      5,
      15 * 60_000,
      "密码修改请求过于频繁，",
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
      typeof record.currentPassword !== "string" ||
      typeof record.newPassword !== "string"
    ) {
      throw new ApiError(
        "INVALID_REQUEST",
        "请填写当前密码和新密码。",
        400,
      );
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    await changePassword({
      userId: user.id,
      currentPassword: record.currentPassword,
      newPassword: record.newPassword,
      keepTokenHash: token ? hashSessionToken(token) : null,
    });
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Auth password change error",
      fallbackCode: "AUTH_FAILED",
      fallbackMessage: "密码修改失败，请稍后重试。",
    });
  }
}
