if (typeof window !== "undefined") {
  throw new Error(
    "简历 AI 错误处理模块不能在浏览器中运行。",
  );
}

import type { NextResponse } from "next/server";

import type { ResumeAiErrorBody } from "@/lib/resume-ai/types";
import { DeepSeekError, type DeepSeekErrorCode } from "@/lib/server/deepseek";
import { errorResponse } from "@/lib/server/http";
import { ResumeAiServiceError } from "@/lib/server/resume-ai";

type MappedResumeAiError = {
  code: ResumeAiErrorBody["error"]["code"];
  message: string;
  status: number;
};

const DEEPSEEK_ERROR_MAPPINGS: Partial<
  Record<DeepSeekErrorCode, MappedResumeAiError>
> = {
  MISSING_API_KEY: {
    code: "AI_NOT_CONFIGURED",
    message:
      "AI 深度分析服务尚未配置，请联系管理员检查服务端环境变量后重试。",
    status: 503,
  },
  AUTHENTICATION_FAILED: {
    code: "AI_AUTHENTICATION_FAILED",
    message:
      "AI 分析服务认证失败，请联系管理员检查服务端 DeepSeek 配置。",
    status: 502,
  },
  INSUFFICIENT_BALANCE: {
    code: "AI_INSUFFICIENT_BALANCE",
    message:
      "AI 分析服务账户余额不足，暂时无法完成分析，请稍后重试或联系管理员。",
    status: 503,
  },
  RATE_LIMITED: {
    code: "AI_RATE_LIMITED",
    message: "AI 分析请求过于频繁，请稍后再试。",
    status: 429,
  },
  TIMEOUT: {
    code: "AI_TIMEOUT",
    message: "AI 分析超时，未生成完整结果，请稍后重新分析。",
    status: 504,
  },
  UPSTREAM_TIMEOUT: {
    code: "AI_TIMEOUT",
    message: "AI 分析超时，未生成完整结果，请稍后重新分析。",
    status: 504,
  },
  INVALID_RESPONSE: {
    code: "AI_INVALID_RESPONSE",
    message: "AI 返回了无法识别的内容，请重新分析。",
    status: 502,
  },
  NETWORK_ERROR: {
    code: "AI_UPSTREAM_UNAVAILABLE",
    message: "AI 分析服务暂时不可用，请稍后重新分析。",
    status: 503,
  },
  UPSTREAM_BAD_REQUEST: {
    code: "AI_UPSTREAM_UNAVAILABLE",
    message: "AI 分析服务暂时无法处理该请求，请稍后重新分析。",
    status: 503,
  },
  UPSTREAM_ERROR: {
    code: "AI_UPSTREAM_UNAVAILABLE",
    message: "AI 分析服务暂时不可用，请稍后重新分析。",
    status: 503,
  },
  SERVER_ERROR: {
    code: "AI_UPSTREAM_UNAVAILABLE",
    message: "AI 分析服务暂时不可用，请稍后重新分析。",
    status: 503,
  },
};

export function resumeAiErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof ResumeAiServiceError) {
    console.error("Resume AI service error:", error.code, error.message);
    if (error.code === "INVALID_INPUT") {
      return errorResponse(
        "INVALID_REQUEST",
        "AI 分析请求参数无效，请重新点击页面上的分析按钮。",
        400,
      );
    }
    if (error.code === "INCOMPLETE_OUTPUT") {
      return errorResponse(
        "AI_INCOMPLETE_RESPONSE",
        "AI 分析未完整生成，可能达到输出上限。未展示不完整结果，请重新分析。",
        502,
      );
    }
    return errorResponse(
      "AI_INVALID_RESPONSE",
      "AI 返回的分析结构不符合要求，未展示任何结果。请重新分析。",
      502,
    );
  }

  if (error instanceof DeepSeekError) {
    console.error(
      "Resume AI DeepSeek error:",
      error.code,
      error.status ?? "no-status",
    );
    const mapped = DEEPSEEK_ERROR_MAPPINGS[error.code] ?? {
      code: "AI_ANALYSIS_FAILED",
      message: "AI 分析失败，请稍后重新分析。",
      status: 500,
    };
    return errorResponse(mapped.code, mapped.message, mapped.status);
  }

  return null;
}
