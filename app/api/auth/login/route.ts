import { NextResponse } from "next/server";

import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SESSION_TTL_SECONDS,
  loginAccount,
  normalizeEmail,
} from "@/lib/server/auth";
import {
  errorResponse,
  handleApiError,
} from "@/lib/server/http";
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
    const address = getClientAddress(request);
    await enforceRateLimit(
      `auth:login:ip:${address}`,
      200,
      5 * 60_000,
      "登录请求过于频繁，",
    );
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "INVALID_INPUT",
        "请求内容无法读取，请刷新页面后重试。",
        400,
      );
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return errorResponse("INVALID_INPUT", "请求格式不正确。", 400);
    }

    const record = body as Record<string, unknown>;
    if (
      typeof record.email !== "string" ||
      typeof record.password !== "string" ||
      !record.email.trim() ||
      !record.password
    ) {
      return errorResponse(
        "INVALID_INPUT",
        "请输入邮箱和密码。",
        400,
      );
    }

    await enforceRateLimit(
      `auth:login:email:${address}:${normalizeEmail(record.email).slice(0, 320)}`,
      15,
      5 * 60_000,
      "该账号登录尝试过于频繁，",
    );
    const result = await loginAccount(
      record.email,
      record.password,
      typeof record.mfaCode === "string" ? record.mfaCode : null,
    );
    const response = NextResponse.json(
      { ok: true, user: result.user },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(SESSION_COOKIE_NAME, result.token, {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: SESSION_TTL_SECONDS,
    });
    return response;
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Auth login error",
      fallbackMessage: "登录失败，请稍后重试。",
      fallbackCode: "AUTH_FAILED",
    });
  }
}
