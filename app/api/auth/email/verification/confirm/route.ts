import { NextResponse } from "next/server";

import { verifyEmailWithToken } from "@/lib/server/account-trust";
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
      `auth:verify-email:confirm:${getClientAddress(request)}`,
      30,
      15 * 60_000,
      "验证请求过于频繁，",
    );
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    const token =
      typeof body === "object" && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>).token
        : null;
    if (typeof token !== "string" || !token) {
      throw new ApiError("INVALID_REQUEST", "缺少邮箱验证令牌。", 400);
    }
    await verifyEmailWithToken(token);
    return NextResponse.json(
      { ok: true, message: "邮箱验证成功。" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Verification email confirm error",
      fallbackMessage: "邮箱验证失败，请重新申请验证邮件。",
    });
  }
}
