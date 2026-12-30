if (typeof window !== "undefined") {
  throw new Error(
    "模拟面试路由错误处理模块不能在浏览器中运行。",
  );
}

import type { NextResponse } from "next/server";

import { DeepSeekError } from "@/lib/server/deepseek";
import { errorResponse } from "@/lib/server/http";
import {
  InterviewServiceError,
} from "@/lib/server/interview";
import { mapDeepSeekError } from "@/lib/server/ai-http";

export function interviewAiErrorResponse(
  error: unknown,
): NextResponse | null {
  if (error instanceof InterviewServiceError) {
    console.error(
      "Interview service error:",
      error.code,
      error.message,
    );
    return errorResponse(
      error.code === "INVALID_INPUT"
        ? "INVALID_REQUEST"
        : error.code === "INCOMPLETE_OUTPUT"
          ? "AI_INCOMPLETE_RESPONSE"
          : "AI_INVALID_RESPONSE",
      error.code === "INVALID_INPUT"
        ? error.message
        : error.code === "INCOMPLETE_OUTPUT"
          ? "AI 模拟面试未完整生成，未保存当前步骤。请重试。"
          : "AI 返回的模拟面试结果不符合结构或事实校验要求，未保存当前步骤。请重试。",
      error.code === "INVALID_INPUT" ? 400 : 502,
    );
  }
  if (error instanceof DeepSeekError) {
    console.error(
      "Interview DeepSeek error:",
      error.code,
      error.status ?? "no-status",
    );
    const mapped = mapDeepSeekError(error);
    return errorResponse(mapped.code, mapped.message, mapped.status);
  }
  return null;
}
