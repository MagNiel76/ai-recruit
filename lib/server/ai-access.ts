if (typeof window !== "undefined") {
  throw new Error(
    "AI 访问授权模块不能在浏览器中运行。",
  );
}

import type { AuthUser } from "@/lib/auth/types";
import { ApiError } from "./http";
import { isEmailVerificationRequired } from "./consent";

export function requireAiAccess(user: AuthUser) {
  if (!user.aiConsentGranted) {
    throw new ApiError(
      "AI_CONSENT_REQUIRED",
      "请先阅读并同意《AI 数据处理授权》，然后再使用 AI 功能。请前往“账号与资料”完成授权。",
      403,
    );
  }
  if (
    isEmailVerificationRequired() &&
    !user.emailVerifiedAt
  ) {
    throw new ApiError(
      "EMAIL_VERIFICATION_REQUIRED",
      "请先验证邮箱，然后再使用 AI 功能。请前往“账号与资料”发送验证邮件。",
      403,
    );
  }
}
