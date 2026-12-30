import { NextResponse } from "next/server";

import { sendVerificationEmailForUser } from "@/lib/server/account-trust";
import { isEmailDeliveryConfigured, getEmailOrigin } from "@/lib/server/email";
import { emailServiceErrorResponse } from "@/lib/server/email-http";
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

const noStoreHeaders = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    await enforceRateLimit(
      `auth:verify-email:${user.id}`,
      3,
      60 * 60_000,
      "验证邮件发送过于频繁，",
    );
    if (user.emailVerifiedAt) {
      return NextResponse.json(
        { ok: true, alreadyVerified: true, message: "当前邮箱已经验证。" },
        { status: 200, headers: noStoreHeaders },
      );
    }
    if (!isEmailDeliveryConfigured()) {
      throw new ApiError(
        "EMAIL_SERVICE_UNAVAILABLE",
        "邮件服务尚未配置，请联系管理员设置真实 SMTP 和发件地址后再试。",
        503,
      );
    }
    const sent = await sendVerificationEmailForUser({
      userId: user.id,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      origin: getEmailOrigin(request),
    });
    return NextResponse.json(
      {
        ok: true,
        alreadyVerified: sent.alreadyVerified,
        sent: sent.sent,
        message: sent.sent
          ? "验证邮件已发送，请查收并在 24 小时内确认。"
          : "当前邮箱已经验证。",
      },
      { status: 200, headers: noStoreHeaders },
    );
  } catch (error) {
    const handled = emailServiceErrorResponse(error);
    if (handled) return handled;
    return handleApiError(error, {
      logLabel: "Verification email resend error",
      fallbackMessage: "验证邮件发送失败，请稍后重试。",
    });
  }
}
