if (typeof window !== "undefined") {
  throw new Error(
    "AI 价格估算模块不能在浏览器中运行。",
  );
}

import type { DeepSeekModel } from "@/lib/server/deepseek";

export type DeepSeekPricingPeriod = "peak" | "off_peak";

export type PricePair = {
  peak: number;
  offPeak: number;
};

export type ModelPrice = {
  cachedInput: PricePair;
  uncachedInput: PricePair;
  output: PricePair;
};

// 官方 DeepSeek 价格页（2026-12-29 核验），单位：人民币元 / 百万 tokens。
// 工作日（北京时间，不含法定节假日）09:00-12:00、14:00-18:00 为高峰时段。
const DEFAULT_PRICE_TABLE: Record<DeepSeekModel, ModelPrice> = {
  "deepseek-flash": {
    cachedInput: { peak: 0.04, offPeak: 0.02 },
    uncachedInput: { peak: 2, offPeak: 1 },
    output: { peak: 8, offPeak: 4 },
  },
  "deepseek-v4-pro": {
    cachedInput: { peak: 0.3, offPeak: 0.15 },
    uncachedInput: { peak: 9, offPeak: 4.5 },
    output: { peak: 27, offPeak: 13.5 },
  },
};

const DEFAULT_PRICING_VERSION = "deepseek-cny-2026-12-29";

function readNonNegativeNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function readPricePair(value: unknown): PricePair | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const peak = readNonNegativeNumber(record.peak);
  const offPeak = readNonNegativeNumber(record.offPeak);
  if (peak === null || offPeak === null) return null;
  return { peak, offPeak };
}

function readModelPrice(value: unknown): ModelPrice | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const cachedInput = readPricePair(record.cachedInput);
  const uncachedInput = readPricePair(record.uncachedInput);
  const output = readPricePair(record.output);
  if (!cachedInput || !uncachedInput || !output) return null;
  return { cachedInput, uncachedInput, output };
}

function readPriceOverrides(): Partial<Record<DeepSeekModel, ModelPrice>> {
  const raw = process.env.DEEPSEEK_PRICING_JSON?.trim();
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const record = parsed as Record<string, unknown>;
    const result: Partial<Record<DeepSeekModel, ModelPrice>> = {};
    for (const model of Object.keys(DEFAULT_PRICE_TABLE) as DeepSeekModel[]) {
      const price = readModelPrice(record[model]);
      if (price) result[model] = price;
    }
    return result;
  } catch {
    return {};
  }
}

export function getDeepSeekPriceTable(): Record<DeepSeekModel, ModelPrice> {
  const overrides = readPriceOverrides();
  return {
    "deepseek-flash": overrides["deepseek-flash"] ?? DEFAULT_PRICE_TABLE["deepseek-flash"],
    "deepseek-v4-pro":
      overrides["deepseek-v4-pro"] ?? DEFAULT_PRICE_TABLE["deepseek-v4-pro"],
  };
}

export function getDeepSeekPricingVersion() {
  return process.env.DEEPSEEK_PRICING_VERSION?.trim() || DEFAULT_PRICING_VERSION;
}

export type DeepSeekPricingSnapshot = {
  version: string;
  table: Record<DeepSeekModel, ModelPrice>;
};

export function getDefaultPricingSnapshot(): DeepSeekPricingSnapshot {
  return {
    version: getDeepSeekPricingVersion(),
    table: getDeepSeekPriceTable(),
  };
}

export function parseModelPriceTable(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const flash = readModelPrice(record["deepseek-flash"]);
  const pro = readModelPrice(record["deepseek-v4-pro"]);
  if (!flash || !pro) return null;
  return {
    "deepseek-flash": flash,
    "deepseek-v4-pro": pro,
  } satisfies Record<DeepSeekModel, ModelPrice>;
}

const beijingClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23",
});

/**
 * 按北京时间判断工作日高峰/空闲时段。
 * 估算不包含中国法定节假日日历，节假日实际计费可能低于估算。
 */
export function getDeepSeekPricingPeriod(
  at: Date = new Date(),
): DeepSeekPricingPeriod {
  if (!Number.isFinite(at.getTime())) return "off_peak";
  const parts = Object.fromEntries(
    beijingClock
      .formatToParts(at)
      .filter((part) => part.type === "weekday" || part.type === "hour")
      .map((part) => [part.type, part.value]),
  );
  const weekday = parts.weekday;
  const hour = Number(parts.hour);
  const isWeekday = ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekday ?? "");
  const isPeakHour =
    Number.isInteger(hour) &&
    ((hour >= 9 && hour < 12) || (hour >= 14 && hour < 18));
  return isWeekday && isPeakHour ? "peak" : "off_peak";
}

function roundCny(value: number) {
  return Number(value.toFixed(8));
}

export type DeepSeekCostEstimate = {
  amountCny: number;
  currency: "CNY";
  priceVersion: string;
  period: DeepSeekPricingPeriod;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
};

export function estimateDeepSeekCost({
  model,
  promptTokens,
  completionTokens,
  cachedTokens = 0,
  at = new Date(),
  pricing,
}: {
  model: string;
  promptTokens: number;
  completionTokens: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  at?: Date;
  pricing?: DeepSeekPricingSnapshot | null;
}): DeepSeekCostEstimate | null {
  const table = pricing?.table ?? getDeepSeekPriceTable();
  const price = table[model as DeepSeekModel];
  if (!price) return null;
  const safePrompt = Number.isFinite(promptTokens)
    ? Math.max(0, promptTokens)
    : 0;
  const safeCompletion = Number.isFinite(completionTokens)
    ? Math.max(0, completionTokens)
    : 0;
  const safeCached = Math.min(
    safePrompt,
    Number.isFinite(cachedTokens) ? Math.max(0, cachedTokens) : 0,
  );
  const uncached = safePrompt - safeCached;
  const period = getDeepSeekPricingPeriod(at);
  const pick = (pair: PricePair) =>
    period === "peak" ? pair.peak : pair.offPeak;
  const amountCny =
    (safeCached * pick(price.cachedInput) +
      uncached * pick(price.uncachedInput) +
      safeCompletion * pick(price.output)) /
    1_000_000;

  return {
    amountCny: roundCny(amountCny),
    currency: "CNY",
    priceVersion: pricing?.version ?? getDeepSeekPricingVersion(),
    period,
    cachedInputTokens: safeCached,
    uncachedInputTokens: uncached,
    outputTokens: safeCompletion,
  };
}
