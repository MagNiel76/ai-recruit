if (typeof window !== "undefined") {
  throw new Error(
    "AI 路由错误处理模块不能在浏览器中运行。",
  );
}

import { DeepSeekError } from "@/lib/server/deepseek";

export type MappedAiError = {
  code: string;
  message: string;
  status: number;
};

export function mapDeepSeekError(error: DeepSeekError): MappedAiError {
  switch (error.code) {
    case "MISSING_API_KEY":
      return {
        code: "AI_NOT_CONFIGURED",
        message:
          "AI 服务尚未配置，请联系管理员检查服务端环境变量后重试。",
        status: 503,
      };
    case "AUTHENTICATION_FAILED":
      return {
        code: "AI_AUTHENTICATION_FAILED",
        message:
          "AI 服务认证失败，请联系管理员检查服务端 DeepSeek 配置。",
        status: 502,
      };
    case "INSUFFICIENT_BALANCE":
      return {
        code: "AI_INSUFFICIENT_BALANCE",
        message:
          "AI 服务账户余额不足，暂时无法完成分析，请稍后重试或联系管理员。",
        status: 503,
      };
    case "RATE_LIMITED":
      return {
        code: "AI_RATE_LIMITED",
        message: "AI 请求过于频繁，请稍后再试。",
        status: 429,
      };
    case "TIMEOUT":
    case "UPSTREAM_TIMEOUT":
      return {
        code: "AI_TIMEOUT",
        message: "AI 请求超时，未生成完整结果，请稍后重试。",
        status: 504,
      };
    case "INVALID_RESPONSE":
      return {
        code: "AI_INVALID_RESPONSE",
        message: "AI 返回了无法识别的内容，请稍后重试。",
        status: 502,
      };
    case "NETWORK_ERROR":
    case "SERVER_ERROR":
    case "UPSTREAM_BAD_REQUEST":
    case "UPSTREAM_ERROR":
      return {
        code: "AI_UPSTREAM_UNAVAILABLE",
        message: "AI 服务暂时不可用，请稍后重试。",
        status: 503,
      };
    default:
      return {
        code: "AI_ANALYSIS_FAILED",
        message: "AI 处理失败，请稍后重试。",
        status: 500,
      };
  }
}
