if (typeof window !== "undefined") {
  throw new Error(
    "DeepSeek 服务端模块不能在浏览器中运行，请只在服务端代码中引用。",
  );
}

/**
 * DeepSeek Chat Completions 统一服务端调用模块。
 *
 * 本模块直接使用 DeepSeek 官方 OpenAI 兼容接口，不依赖第三方 AI SDK。
 * API Key 只在服务端从 DEEPSEEK_API_KEY 读取，不会写入错误消息或返回给调用方。
 */

export const DEEPSEEK_CHAT_COMPLETIONS_URL =
  "https://api.deepseek.com/chat/completions";

export const DEEPSEEK_MODELS = [
  "deepseek-flash",
  "deepseek-v4-pro",
] as const;

export type DeepSeekModel = (typeof DEEPSEEK_MODELS)[number];

export const DEEPSEEK_DEFAULT_MODEL: DeepSeekModel = "deepseek-flash";
export const DEEPSEEK_DEFAULT_TIMEOUT_MS = 60_000;
export const DEEPSEEK_MIN_TIMEOUT_MS = 1_000;
export const DEEPSEEK_MAX_TIMEOUT_MS = 120_000;
export const DEEPSEEK_MAX_OUTPUT_TOKENS = 393_216;

import {
  captureAiCompletion,
  getCurrentAiAttemptNo,
} from "./ai-telemetry";
import { getAiOutputLimit } from "./ai-limits";

export type DeepSeekRole = "system" | "user" | "assistant";

export type DeepSeekMessage = {
  role: DeepSeekRole;
  content: string;
  name?: string;
};

export type DeepSeekThinking = {
  type: "enabled" | "disabled";
};

export type DeepSeekReasoningEffort = "none" | "low" | "high" | "max";

export type DeepSeekResponseFormat = {
  type: "text" | "json_object";
};

export type DeepSeekChatInput = {
  messages: readonly DeepSeekMessage[];
  model?: DeepSeekModel;
  temperature?: number;
  maxTokens?: number;
  thinking?: DeepSeekThinking;
  reasoningEffort?: DeepSeekReasoningEffort;
  responseFormat?: DeepSeekResponseFormat;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export type DeepSeekUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens?: number;
  reasoningTokens?: number;
};

export type DeepSeekChatResult = {
  content: string;
  reasoningContent: string | null;
  model: string;
  finishReason: string | null;
  usage: DeepSeekUsage;
  usageAvailable: boolean;
};

export type DeepSeekErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_INPUT"
  | "TIMEOUT"
  | "ABORTED"
  | "NETWORK_ERROR"
  | "AUTHENTICATION_FAILED"
  | "INSUFFICIENT_BALANCE"
  | "RATE_LIMITED"
  | "UPSTREAM_BAD_REQUEST"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_ERROR"
  | "SERVER_ERROR"
  | "INVALID_RESPONSE";

export class DeepSeekError extends Error {
  readonly code: DeepSeekErrorCode;
  readonly status?: number;

  constructor(
    code: DeepSeekErrorCode,
    message: string,
    options?: { status?: number },
  ) {
    super(message);
    this.name = "DeepSeekError";
    this.code = code;
    if (options?.status !== undefined) {
      this.status = options.status;
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

type DeepSeekRequestPayload = {
  model: DeepSeekModel;
  messages: DeepSeekMessage[];
  stream: false;
  temperature?: number;
  max_tokens?: number;
  thinking?: DeepSeekThinking;
  reasoning_effort?: DeepSeekReasoningEffort;
  response_format?: DeepSeekResponseFormat;
};

type ValidatedChatInput = {
  payload: DeepSeekRequestPayload;
  timeoutMs: number;
  signal?: AbortSignal;
};

const roleValues: readonly DeepSeekRole[] = ["system", "user", "assistant"];
const reasoningEffortValues: readonly DeepSeekReasoningEffort[] = [
  "none",
  "low",
  "high",
  "max",
];
const responseFormatValues: readonly DeepSeekResponseFormat["type"][] = [
  "text",
  "json_object",
];

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isDeepSeekModel(value: unknown): value is DeepSeekModel {
  return (
    typeof value === "string" &&
    (DEEPSEEK_MODELS as readonly string[]).includes(value)
  );
}

function invalidInput(detail: string): never {
  throw new DeepSeekError(
    "INVALID_INPUT",
    `DeepSeek 请求参数无效：${detail}。`,
  );
}

function invalidResponse(detail: string): never {
  throw new DeepSeekError(
    "INVALID_RESPONSE",
    `DeepSeek 返回了无法识别的响应：${detail}。`,
  );
}

/**
 * 仅返回配置状态，绝不返回 Key 或其片段。
 * 每次调用时读取环境变量，因此修改 .env.local 并重启服务后即可生效。
 */
export function isDeepSeekConfigured(): boolean {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  return Boolean(apiKey);
}

export function getDeepSeekConfigStatus(): {
  configured: boolean;
  model: DeepSeekModel;
} {
  return {
    configured: isDeepSeekConfigured(),
    model: DEEPSEEK_DEFAULT_MODEL,
  };
}

function validateMessages(value: unknown): DeepSeekMessage[] {
  if (!Array.isArray(value) || value.length === 0) {
    invalidInput("messages 必须是非空数组");
  }

  return value.map((rawMessage, index) => {
    const message = asRecord(rawMessage);
    if (!message) {
      invalidInput(`messages[${index}] 必须是对象`);
    }

    const role = message.role;
    if (
      typeof role !== "string" ||
      !roleValues.includes(role as DeepSeekRole)
    ) {
      invalidInput(
        `messages[${index}].role 必须是 system、user 或 assistant`,
      );
    }

    if (
      typeof message.content !== "string" ||
      message.content.trim().length === 0
    ) {
      invalidInput(`messages[${index}].content 必须是非空字符串`);
    }

    if (message.name !== undefined) {
      if (
        typeof message.name !== "string" ||
        message.name.trim().length === 0
      ) {
        invalidInput(`messages[${index}].name 必须是非空字符串`);
      }
    }

    const cleaned: DeepSeekMessage = {
      role: role as DeepSeekRole,
      content: message.content,
    };
    if (typeof message.name === "string") {
      cleaned.name = message.name;
    }
    return cleaned;
  });
}

function validateInput(input: DeepSeekChatInput): ValidatedChatInput {
  const rawInput = asRecord(input);
  if (!rawInput) {
    invalidInput("请求体必须是对象");
  }

  const messages = validateMessages(rawInput.messages);

  let model: DeepSeekModel = DEEPSEEK_DEFAULT_MODEL;
  if (rawInput.model !== undefined) {
    if (!isDeepSeekModel(rawInput.model)) {
      invalidInput(
        `model 必须是 ${DEEPSEEK_MODELS.join(" 或 ")}`,
      );
    }
    model = rawInput.model;
  }

  const payload: DeepSeekRequestPayload = {
    model,
    messages,
    stream: false,
  };

  if (rawInput.temperature !== undefined) {
    if (
      typeof rawInput.temperature !== "number" ||
      !Number.isFinite(rawInput.temperature) ||
      rawInput.temperature < 0 ||
      rawInput.temperature > 2
    ) {
      invalidInput("temperature 必须是 0 到 2 之间的数字");
    }
    payload.temperature = rawInput.temperature;
  }

  if (rawInput.maxTokens !== undefined) {
    if (
      typeof rawInput.maxTokens !== "number" ||
      !Number.isInteger(rawInput.maxTokens) ||
      rawInput.maxTokens < 1 ||
      rawInput.maxTokens > DEEPSEEK_MAX_OUTPUT_TOKENS
    ) {
      invalidInput(
        `maxTokens 必须是 1 到 ${DEEPSEEK_MAX_OUTPUT_TOKENS} 之间的整数`,
      );
    }
    payload.max_tokens = rawInput.maxTokens;
  }
  const configuredLimit = getAiOutputLimit();
  if (configuredLimit !== null) {
    payload.max_tokens =
      payload.max_tokens === undefined
        ? configuredLimit
        : Math.min(payload.max_tokens, configuredLimit);
  }

  if (rawInput.thinking !== undefined) {
    const thinking = asRecord(rawInput.thinking);
    if (
      !thinking ||
      (thinking.type !== "enabled" && thinking.type !== "disabled")
    ) {
      invalidInput("thinking.type 必须是 enabled 或 disabled");
    }
    payload.thinking = { type: thinking.type };
  }

  if (rawInput.reasoningEffort !== undefined) {
    if (
      typeof rawInput.reasoningEffort !== "string" ||
      !reasoningEffortValues.includes(
        rawInput.reasoningEffort as DeepSeekReasoningEffort,
      )
    ) {
      invalidInput(
        `reasoningEffort 必须是 ${reasoningEffortValues.join("、")}`,
      );
    }
    payload.reasoning_effort =
      rawInput.reasoningEffort as DeepSeekReasoningEffort;
  }

  if (rawInput.responseFormat !== undefined) {
    const responseFormat = asRecord(rawInput.responseFormat);
    if (
      !responseFormat ||
      typeof responseFormat.type !== "string" ||
      !responseFormatValues.includes(
        responseFormat.type as DeepSeekResponseFormat["type"],
      )
    ) {
      invalidInput("responseFormat.type 必须是 text 或 json_object");
    }
    payload.response_format = {
      type: responseFormat.type as DeepSeekResponseFormat["type"],
    };
  }

  let timeoutMs = DEEPSEEK_DEFAULT_TIMEOUT_MS;
  if (rawInput.timeoutMs !== undefined) {
    if (
      typeof rawInput.timeoutMs !== "number" ||
      !Number.isInteger(rawInput.timeoutMs) ||
      rawInput.timeoutMs < DEEPSEEK_MIN_TIMEOUT_MS ||
      rawInput.timeoutMs > DEEPSEEK_MAX_TIMEOUT_MS
    ) {
      invalidInput(
        `timeoutMs 必须是 ${DEEPSEEK_MIN_TIMEOUT_MS} 到 ${DEEPSEEK_MAX_TIMEOUT_MS} 之间的整数`,
      );
    }
    timeoutMs = rawInput.timeoutMs;
  }

  let signal: AbortSignal | undefined;
  if (rawInput.signal !== undefined) {
    const candidate = rawInput.signal;
    if (
      typeof candidate !== "object" ||
      candidate === null ||
      typeof (candidate as AbortSignal).aborted !== "boolean" ||
      typeof (candidate as AbortSignal).addEventListener !== "function" ||
      typeof (candidate as AbortSignal).removeEventListener !== "function"
    ) {
      invalidInput("signal 必须是有效的 AbortSignal");
    }
    signal = candidate as AbortSignal;
  }

  return { payload, timeoutMs, signal };
}

function toTokenCount(value: unknown): number | undefined {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0
    ? value
    : undefined;
}

function parseUsage(value: unknown): {
  usage: DeepSeekUsage;
  available: boolean;
} {
  const usage = asRecord(value);
  if (!usage) {
    return {
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      available: false,
    };
  }

  const promptTokens = toTokenCount(usage.prompt_tokens) ?? 0;
  const completionTokens = toTokenCount(usage.completion_tokens) ?? 0;
  const totalTokens = toTokenCount(usage.total_tokens) ?? 0;
  const result: DeepSeekUsage = {
    promptTokens,
    completionTokens,
    totalTokens,
  };

  const promptDetails = asRecord(usage.prompt_tokens_details);
  const cachedTokens =
    toTokenCount(promptDetails?.cached_tokens) ??
    toTokenCount(usage.prompt_cache_hit_tokens);
  if (cachedTokens !== undefined) {
    result.cachedTokens = cachedTokens;
  }

  const completionDetails = asRecord(usage.completion_tokens_details);
  const reasoningTokens = toTokenCount(completionDetails?.reasoning_tokens);
  if (reasoningTokens !== undefined) {
    result.reasoningTokens = reasoningTokens;
  }

  const available =
    toTokenCount(usage.prompt_tokens) !== undefined ||
    toTokenCount(usage.completion_tokens) !== undefined ||
    toTokenCount(usage.total_tokens) !== undefined;
  return { usage: result, available };
}

function parseSuccessResponse(payload: unknown): DeepSeekChatResult {
  const response = asRecord(payload);
  if (!response) {
    invalidResponse("响应体不是 JSON 对象");
  }

  if (typeof response.model !== "string" || response.model.trim() === "") {
    invalidResponse("缺少模型名称");
  }

  if (!Array.isArray(response.choices) || response.choices.length === 0) {
    invalidResponse("缺少 choices");
  }

  const firstChoice = asRecord(response.choices[0]);
  if (!firstChoice) {
    invalidResponse("choices[0] 格式无效");
  }

  const message = asRecord(firstChoice.message);
  if (!message) {
    invalidResponse("缺少消息内容");
  }

  if (typeof message.content !== "string") {
    invalidResponse("缺少文本 content");
  }

  if (
    message.reasoning_content !== undefined &&
    message.reasoning_content !== null &&
    typeof message.reasoning_content !== "string"
  ) {
    invalidResponse("reasoning_content 格式无效");
  }

  if (
    firstChoice.finish_reason !== undefined &&
    firstChoice.finish_reason !== null &&
    typeof firstChoice.finish_reason !== "string"
  ) {
    invalidResponse("finish_reason 格式无效");
  }

  const parsedUsage = parseUsage(response.usage);
  return {
    content: message.content,
    reasoningContent:
      typeof message.reasoning_content === "string"
        ? message.reasoning_content
        : null,
    model: response.model,
    finishReason:
      typeof firstChoice.finish_reason === "string"
        ? firstChoice.finish_reason
        : null,
    usage: parsedUsage.usage,
    usageAvailable: parsedUsage.available,
  };
}

function sanitizeUpstreamDetail(
  value: string,
  apiKey: string,
): string | null {
  let sanitized = value;
  if (apiKey) {
    sanitized = sanitized.split(apiKey).join("[REDACTED]");
  }
  sanitized = sanitized
    .replace(/Bearer\s+[^\s"'\\]+/gi, "Bearer [REDACTED]")
    .replace(/\bsk-[A-Za-z0-9_-]{6,}\b/g, "[REDACTED]")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!sanitized) return null;
  return sanitized.length > 200
    ? `${sanitized.slice(0, 200)}…`
    : sanitized;
}

function extractUpstreamDetail(
  bodyText: string,
  apiKey: string,
): string | null {
  try {
    const payload = asRecord(JSON.parse(bodyText));
    const error = asRecord(payload?.error);
    return typeof error?.message === "string"
      ? sanitizeUpstreamDetail(error.message, apiKey)
      : null;
  } catch {
    return null;
  }
}

function createUpstreamError(
  status: number,
  bodyText: string,
  apiKey: string,
): DeepSeekError {
  const detail = extractUpstreamDetail(bodyText, apiKey);
  const withDetail = (message: string) =>
    detail ? `${message}（上游信息：${detail}）` : message;

  if (status === 401) {
    return new DeepSeekError(
      "AUTHENTICATION_FAILED",
      withDetail(
        "DeepSeek API Key 无效或认证失败，请检查 .env.local 中的 DEEPSEEK_API_KEY 是否正确。",
      ),
      { status },
    );
  }
  if (status === 402) {
    return new DeepSeekError(
      "INSUFFICIENT_BALANCE",
      withDetail("DeepSeek 账户余额不足，请充值后重试。"),
      { status },
    );
  }
  if (status === 429) {
    return new DeepSeekError(
      "RATE_LIMITED",
      withDetail("DeepSeek 请求过于频繁，已触发速率限制，请稍后重试。"),
      { status },
    );
  }
  if (status === 408 || status === 504) {
    return new DeepSeekError(
      "UPSTREAM_TIMEOUT",
      withDetail("DeepSeek 服务响应超时，请稍后重试。"),
      { status },
    );
  }
  if (status >= 500) {
    return new DeepSeekError(
      "SERVER_ERROR",
      withDetail("DeepSeek 服务暂时不可用，请稍后重试。"),
      { status },
    );
  }
  if (status >= 400) {
    return new DeepSeekError(
      "UPSTREAM_BAD_REQUEST",
      withDetail(`DeepSeek 拒绝了本次请求（HTTP ${status}）。`),
      { status },
    );
  }
  return new DeepSeekError(
    "UPSTREAM_ERROR",
    withDetail(`DeepSeek 返回了异常状态（HTTP ${status}）。`),
    { status },
  );
}

/**
 * 调用一次非流式 Chat Completions。
 *
 * - 只请求 DeepSeek 官方 HTTPS 接口，使用 DEEPSEEK_API_KEY 环境变量。
 * - 本地参数校验失败、缺少 Key、超时、取消、网络或上游错误均抛出 DeepSeekError。
 * - 不自动重试，避免在结果不确定时产生重复请求与重复计费。
 */
export async function createDeepSeekChatCompletion(
  input: DeepSeekChatInput,
): Promise<DeepSeekChatResult> {
  const { payload, timeoutMs, signal } = validateInput(input);

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new DeepSeekError(
      "MISSING_API_KEY",
      "未配置 DEEPSEEK_API_KEY。请先在项目根目录的 .env.local 中填写有效的 DeepSeek API Key，然后重启服务。",
    );
  }

  if (signal?.aborted) {
    throw new DeepSeekError("ABORTED", "DeepSeek 请求已取消。");
  }

  const controller = new AbortController();
  let didTimeout = false;
  const timer = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    signal.addEventListener("abort", forwardAbort, { once: true });
    if (signal.aborted) controller.abort();
  }

  try {
    const response = await fetch(DEEPSEEK_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(
        payload.response_format?.type === "json_object" &&
          getCurrentAiAttemptNo() > 1
          ? {
              ...payload,
              messages: [
                ...payload.messages,
                {
                  role: "system",
                  content:
                    "上一次输出未通过结构或 JSON 校验。请重新生成：只输出一个严格合法的 JSON 对象，字段名、层级、类型和枚举必须与系统要求完全一致；不要包含 Markdown、注释、尾随逗号、额外说明或额外字段。",
                },
              ],
            }
          : payload,
      ),
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    });

    const bodyText = await response.text();

    if (!response.ok) {
      throw createUpstreamError(response.status, bodyText, apiKey);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      invalidResponse("响应体不是有效的 JSON");
    }

    const result = parseSuccessResponse(parsed);
    captureAiCompletion(result);
    return result;
  } catch (error) {
    if (error instanceof DeepSeekError) {
      throw error;
    }
    if (didTimeout) {
      throw new DeepSeekError(
        "TIMEOUT",
        `DeepSeek 请求超时（${timeoutMs} 毫秒），未获得完整响应。`,
      );
    }
    if (signal?.aborted) {
      throw new DeepSeekError("ABORTED", "DeepSeek 请求已取消。");
    }
    throw new DeepSeekError(
      "NETWORK_ERROR",
      "无法连接 DeepSeek 服务，请检查网络连接后重试。",
    );
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener("abort", forwardAbort);
    }
  }
}
