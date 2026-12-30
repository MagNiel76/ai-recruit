if (typeof window !== "undefined") {
  throw new Error(
    "AI 遥测模块不能在浏览器中运行。",
  );
}

import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

import type {
  AiAttemptStatus,
  AiFeature,
} from "@/lib/ai/features";
import type {
  DeepSeekChatResult,
  DeepSeekUsage,
} from "@/lib/server/deepseek";
import { estimateDeepSeekCost } from "./ai-pricing";
import { getActivePriceSnapshot } from "./ai-price-store";
import { query } from "./db";
import { logStructured } from "./log";

type AttemptContext = {
  usage?: DeepSeekUsage;
  usageAvailable: boolean;
  returnedModel?: string;
  finishReason?: string | null;
  attemptNo?: number;
};

const attemptStorage = new AsyncLocalStorage<AttemptContext>();

const SERVICE_ERROR_NAMES = new Set([
  "ResumeAiServiceError",
  "JdAnalysisServiceError",
  "MatchingServiceError",
  "ResumeOptimizerServiceError",
  "InterviewServiceError",
]);

const DEFAULT_REQUESTED_MODEL = "deepseek-flash";

export type AiAttemptRecord = {
  ownerId: string;
  requestId: string;
  attemptNo: number;
  feature: AiFeature;
  model: string;
  status: AiAttemptStatus;
  errorCode: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  cachedTokens: number | null;
  reasoningTokens: number | null;
  usagePresent: boolean;
  estimatedCostCny: number | null;
  currency: string | null;
  priceVersion: string | null;
  pricingPeriod: "peak" | "off_peak" | null;
  durationMs: number;
  finishReason: string | null;
};

export type AiTelemetryDependencies = {
  recordAttempt?: (record: AiAttemptRecord) => Promise<void>;
  wait?: (ms: number) => Promise<void>;
  now?: () => number;
};

type ErrorInfo = {
  name: string;
  code: string | null;
  status: number | null;
};

function readErrorInfo(error: unknown): ErrorInfo {
  if (typeof error !== "object" || error === null) {
    return { name: "UnknownError", code: null, status: null };
  }
  const record = error as {
    name?: unknown;
    code?: unknown;
    status?: unknown;
  };
  return {
    name: typeof record.name === "string" ? record.name : "Error",
    code: typeof record.code === "string" ? record.code : null,
    status: typeof record.status === "number" ? record.status : null,
  };
}

function classifyError(error: unknown): {
  status: AiAttemptStatus;
  errorCode: string;
} {
  const info = readErrorInfo(error);
  if (info.name === "DeepSeekError") {
    if (info.code === "TIMEOUT" || info.code === "UPSTREAM_TIMEOUT") {
      return { status: "timeout", errorCode: info.code };
    }
    if (info.code === "ABORTED") {
      return { status: "aborted", errorCode: info.code };
    }
    return {
      status: "upstream_error",
      errorCode: info.code ?? "UPSTREAM_ERROR",
    };
  }
  if (info.code === "INVALID_OUTPUT") {
    return { status: "validation_failed", errorCode: info.code };
  }
  if (info.code === "INCOMPLETE_OUTPUT") {
    return { status: "incomplete", errorCode: info.code };
  }
  return {
    status: "error",
    errorCode: info.code ?? info.name,
  };
}

export function isRetryableAiError(error: unknown) {
  const info = readErrorInfo(error);
  if (info.name === "DeepSeekError") {
    if (info.code === "INVALID_RESPONSE") return true;
    return (
      info.code === "SERVER_ERROR" &&
      [500, 502, 503, 504, 529].includes(info.status ?? 0)
    );
  }
  return (
    SERVICE_ERROR_NAMES.has(info.name) && info.code === "INVALID_OUTPUT"
  );
}

export function captureAiCompletion(
  result: Pick<
    DeepSeekChatResult,
    "usage" | "usageAvailable" | "model" | "finishReason"
  >,
) {
  const context = attemptStorage.getStore();
  if (!context) return;
  context.usage = result.usage;
  context.usageAvailable = result.usageAvailable;
  context.returnedModel = result.model;
  context.finishReason = result.finishReason;
}

export function getCurrentAiAttemptNo() {
  return attemptStorage.getStore()?.attemptNo ?? 1;
}

async function persistAttempt(record: AiAttemptRecord) {
  await query(
    `INSERT INTO ai_usage_events (
       owner_id, request_id, attempt_no, feature, model, status, error_code,
       prompt_tokens, completion_tokens, total_tokens, cached_tokens,
       reasoning_tokens, usage_present, estimated_cost_cny, currency,
       price_version, pricing_period, duration_ms, finish_reason
     )
     VALUES (
       $1, $2, $3, $4, $5, $6, $7,
       $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19
     )`,
    [
      record.ownerId,
      record.requestId,
      record.attemptNo,
      record.feature,
      record.model,
      record.status,
      record.errorCode,
      record.promptTokens,
      record.completionTokens,
      record.totalTokens,
      record.cachedTokens,
      record.reasoningTokens,
      record.usagePresent,
      record.estimatedCostCny,
      record.currency,
      record.priceVersion,
      record.pricingPeriod,
      record.durationMs,
      record.finishReason,
    ],
  );
}

async function safeRecord(
  record: AiAttemptRecord,
  dependency: AiTelemetryDependencies["recordAttempt"],
) {
  try {
    await (dependency ?? persistAttempt)(record);
  } catch (error) {
    logStructured("error", "ai_telemetry_write_failed", {
      feature: record.feature,
      requestId: record.requestId,
      errorName: error instanceof Error ? error.name : "unknown error",
    });
  }
}

function configuredMaxAttempts() {
  const raw = process.env.AI_AUTO_RETRY_ATTEMPTS?.trim();
  if (!raw) return 2;
  const configured = Number(raw);
  if (!Number.isFinite(configured)) return 2;
  return Math.min(2, Math.max(1, Math.trunc(configured)));
}

function buildAttemptRecord({
  ownerId,
  requestId,
  attemptNo,
  feature,
  requestedModel,
  status,
  errorCode,
  context,
  durationMs,
  pricing,
}: {
  ownerId: string;
  requestId: string;
  attemptNo: number;
  feature: AiFeature;
  requestedModel: string;
  status: AiAttemptStatus;
  errorCode: string | null;
  context: AttemptContext;
  durationMs: number;
  pricing?: Awaited<ReturnType<typeof getActivePriceSnapshot>> | null;
}): AiAttemptRecord {
  const model = context.returnedModel ?? requestedModel;
  const usage = context.usage;
  const usagePresent = Boolean(context.usageAvailable && usage);
  const cost =
    usagePresent && usage
      ? estimateDeepSeekCost({
          model,
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          cachedTokens: usage.cachedTokens,
          pricing: pricing ?? null,
        })
      : null;

  return {
    ownerId,
    requestId,
    attemptNo,
    feature,
    model,
    status,
    errorCode,
    promptTokens: usagePresent ? usage?.promptTokens ?? 0 : null,
    completionTokens: usagePresent ? usage?.completionTokens ?? 0 : null,
    totalTokens: usagePresent ? usage?.totalTokens ?? 0 : null,
    cachedTokens: usagePresent ? usage?.cachedTokens ?? null : null,
    reasoningTokens: usagePresent ? usage?.reasoningTokens ?? null : null,
    usagePresent,
    estimatedCostCny: cost?.amountCny ?? null,
    currency: cost?.currency ?? null,
    priceVersion: cost?.priceVersion ?? null,
    pricingPeriod: cost?.period ?? null,
    durationMs,
    finishReason: context.finishReason ?? null,
  };
}

/**
 * 包装一次 AI 功能调用。
 *
 * - 每次真实调用都会记录一行尝试；允许对“输出校验失败”或可恢复的上游
 *   响应异常最多自动重试一次，且只在 AI 服务返回并通过校验后由路由保存结果。
 * - 余额、鉴权、限流、输入错误、输出截断、客户端取消、具体业务保存失败
 *   都不会在这里重试。
 */
export async function runAiOperation<T>(
  options: {
    ownerId: string;
    feature: AiFeature;
    requestedModel?: string;
    signal?: AbortSignal;
    maxAttempts?: number;
    /** 由外部商业化/幂等层预先生成的请求标识；缺省时保持原有行为。 */
    requestId?: string;
  },
  operation: () => Promise<T>,
  dependencies: AiTelemetryDependencies = {},
): Promise<T> {
  const requestId = options.requestId ?? randomUUID();
  const maxAttempts = Math.min(
    2,
    Math.max(1, options.maxAttempts ?? configuredMaxAttempts()),
  );
  const requestedModel = options.requestedModel ?? DEFAULT_REQUESTED_MODEL;
  const now = dependencies.now ?? Date.now;
  const wait =
    dependencies.wait ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const pricing = await getActivePriceSnapshot().catch(() => null);

  for (let attemptNo = 1; attemptNo <= maxAttempts; attemptNo += 1) {
    const startedAt = now();
    const context: AttemptContext = {
      usageAvailable: false,
      finishReason: null,
      attemptNo,
    };

    try {
      const result = await attemptStorage.run(context, operation);
      await safeRecord(
        buildAttemptRecord({
          ownerId: options.ownerId,
          requestId,
          attemptNo,
          feature: options.feature,
          requestedModel,
          status: "success",
          errorCode: null,
          context,
          durationMs: Math.max(0, Math.round(now() - startedAt)),
          pricing,
        }),
        dependencies.recordAttempt,
      );
      return result;
    } catch (error) {
      const info = readErrorInfo(error);
      const classified = classifyError(error);
      await safeRecord(
        buildAttemptRecord({
          ownerId: options.ownerId,
          requestId,
          attemptNo,
          feature: options.feature,
          requestedModel,
          status: classified.status,
          errorCode: classified.errorCode,
          context,
          durationMs: Math.max(0, Math.round(now() - startedAt)),
          pricing,
        }),
        dependencies.recordAttempt,
      );

      if (
        attemptNo < maxAttempts &&
        !options.signal?.aborted &&
        isRetryableAiError(error)
      ) {
        logStructured("warn", "ai_retry", {
          feature: options.feature,
          attempt: attemptNo,
          errorCode: classified.errorCode,
          requestId,
        });
        await wait(350);
        if (options.signal?.aborted) throw error;
        continue;
      }
      logStructured("error", "ai_failure", {
        feature: options.feature,
        attempt: attemptNo,
        errorName: info.name,
        errorCode: info.code ?? "none",
        requestId,
      });
      throw error;
    }
  }

  throw new Error("AI 操作未执行。");
}
