import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { ApiError, handleApiError } from "@/lib/server/http";
import { startMfaEnrollment } from "@/lib/server/mfa";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireAdminUser();
    await enforceRateLimit(
      `mfa-setup:${user.id}`,
      10,
      10 * 60_000,
      "MFA 设置请求过于频繁，",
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
    const password =
      typeof (body as Record<string, unknown>).password === "string"
        ? (body as Record<string, string>).password
        : "";
    const result = await startMfaEnrollment(user.id, password);
    return NextResponse.json(
      { ok: true, data: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "MFA setup error",
      fallbackMessage: "MFA 设置启动失败，请稍后重试。",
    });
  }
}
