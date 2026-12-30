import { NextResponse } from "next/server";

import {
  AuthServiceError,
  normalizeEmail,
} from "@/lib/server/auth";
import { requestPasswordReset } from "@/lib/server/account-trust";
import {
  EmailServiceError,
  getEmailOrigin,
  isEmailDeliveryConfigured,
} from "@/lib/server/email";
import { emailServiceErrorResponse } from "@/lib/server/email-http";
import { handleApiError } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
  getClientAddress,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const genericMessage =
  "如果该邮箱已注册，我们已发送密码重置链接。请检查收件箱和垃圾邮件，链接 30 分钟内有效。";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const address = getClientAddress(request);
    await enforceRateLimit(
      `auth:forgot:ip:${address}`,
      10,
      15 * 60_000,
      "找回密码请求过于频繁，",
    );
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AuthServiceError("INVALID_INPUT", "请求内容无法读取。", 400);
    }
    const rawEmail =
      typeof body === "object" && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>).email
        : null;
    if (typeof rawEmail !== "string" || !rawEmail.trim()) {
      throw new AuthServiceError("INVALID_INPUT", "请输入注册邮箱。", 400);
    }
    const email = normalizeEmail(rawEmail);
    await enforceRateLimit(
      `auth:forgot:email:${email.slice(0, 320)}`,
      3,
      15 * 60_000,
      "该邮箱的找回密码请求过于频繁，",
    );
    if (!isEmailDeliveryConfigured()) {
      return emailServiceErrorResponse(
        new EmailServiceError(
          "NOT_CONFIGURED",
          "邮件服务尚未配置。",
        ),
      )!;
    }
    try {
      await requestPasswordReset({
        email,
        origin: getEmailOrigin(request),
      });
    } catch (error) {
      if (error instanceof EmailServiceError && error.code === "SEND_FAILED") {
        console.error("Password reset email send failed: SEND_FAILED");
        return NextResponse.json(
          { ok: true, message: genericMessage },
          { status: 202, headers: { "Cache-Control": "no-store" } },
        );
      }
      throw error;
    }
    return NextResponse.json(
      { ok: true, message: genericMessage },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const handled = emailServiceErrorResponse(error);
    if (handled) return handled;
    return handleApiError(error, {
      logLabel: "Password forgot error",
      fallbackMessage: "找回密码请求失败，请稍后重试。",
    });
  }
}
