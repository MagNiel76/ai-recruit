import { NextResponse } from "next/server";

import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  deleteUserAccount,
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

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    await enforceRateLimit(
      `auth:delete-account:${user.id}`,
      5,
      60 * 60_000,
      "账号注销请求过于频繁，",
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
    const password = (body as Record<string, unknown>).password;
    if (typeof password !== "string" || !password) {
      throw new ApiError(
        "INVALID_REQUEST",
        "请输入当前密码以确认注销账号。",
        400,
      );
    }

    await deleteUserAccount(user.id, password);
    const response = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(SESSION_COOKIE_NAME, "", {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Auth account delete error",
      fallbackCode: "AUTH_FAILED",
      fallbackMessage: "账号注销失败，请稍后重试。",
    });
  }
}
