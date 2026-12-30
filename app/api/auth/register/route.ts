import { NextResponse } from "next/server";

import type { UserRole } from "@/lib/auth/types";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SESSION_TTL_SECONDS,
  registerAccount,
} from "@/lib/server/auth";
import {
  sendVerificationEmailForUser,
} from "@/lib/server/account-trust";
import {
  EmailServiceError,
  getEmailOrigin,
  isEmailDeliveryConfigured,
} from "@/lib/server/email";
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
    await enforceRateLimit(
      `auth:register:ip:${getClientAddress(request)}`,
      20,
      60 * 60_000,
      "注册请求过于频繁，",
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
      return errorResponse(
        "INVALID_INPUT",
        "请求格式不正确。",
        400,
      );
    }

    const record = body as Record<string, unknown>;
    if (
      typeof record.email !== "string" ||
      typeof record.password !== "string" ||
      typeof record.name !== "string" ||
      (record.role !== "seeker" && record.role !== "recruiter")
    ) {
      return errorResponse(
        "INVALID_INPUT",
        "请完整填写邮箱、密码、姓名和身份。",
        400,
      );
    }

    const result = await registerAccount({
      email: record.email,
      password: record.password,
      name: record.name,
      role: record.role as UserRole,
      title: typeof record.title === "string" ? record.title : null,
      company: typeof record.company === "string" ? record.company : null,
      acceptTerms: record.acceptTerms === true,
      acceptPrivacy: record.acceptPrivacy === true,
      acceptAiProcessing: record.acceptAiProcessing === true,
      inviteCode:
        typeof record.inviteCode === "string" ? record.inviteCode : null,
    });

    let emailVerificationSent = false;
    if (isEmailDeliveryConfigured()) {
      try {
        const sent = await sendVerificationEmailForUser({
          userId: result.user.id,
          email: result.user.email,
          emailVerifiedAt: result.user.emailVerifiedAt,
          origin: getEmailOrigin(request),
        });
        emailVerificationSent = sent.sent;
      } catch (error) {
        console.error(
          "Registration verification email error:",
          error instanceof EmailServiceError ? error.code : error instanceof Error ? error.name : "unknown",
        );
      }
    }

    const response = NextResponse.json(
      { ok: true, user: result.user, emailVerificationSent },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(SESSION_COOKIE_NAME, result.token, {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: SESSION_TTL_SECONDS,
    });
    return response;
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Auth register error",
      fallbackMessage: "注册失败，请稍后重试。",
      fallbackCode: "AUTH_FAILED",
    });
  }
}
