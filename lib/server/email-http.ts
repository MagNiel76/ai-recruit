if (typeof window !== "undefined") {
  throw new Error(
    "邮件错误处理模块不能在浏览器中运行。",
  );
}

import type { NextResponse } from "next/server";

import { EmailServiceError } from "@/lib/server/email";
import { errorResponse } from "@/lib/server/http";

export function emailServiceErrorResponse(
  error: unknown,
): NextResponse | null {
  if (!(error instanceof EmailServiceError)) return null;
  if (error.code === "NOT_CONFIGURED") {
    return errorResponse(
      "EMAIL_SERVICE_UNAVAILABLE",
      "邮件服务尚未配置，请联系管理员设置真实 SMTP 和发件地址后再试。",
      503,
    );
  }
  return errorResponse(
    "EMAIL_SEND_FAILED",
    "验证邮件暂时无法发送，请稍后重试；如果持续失败，请联系管理员检查邮件服务。",
    503,
  );
}
