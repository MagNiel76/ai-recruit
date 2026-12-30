import assert from "node:assert/strict";
import test from "node:test";

import {
  estimateDeepSeekCost,
  getDeepSeekPricingPeriod,
} from "@/lib/server/ai-pricing";

test("按北京时间工作日与午休/晚间边界判断高峰和空闲时段", () => {
  assert.equal(
    getDeepSeekPricingPeriod(new Date("2026-12-29T01:00:00Z")),
    "peak",
  );
  assert.equal(
    getDeepSeekPricingPeriod(new Date("2026-12-29T02:00:00Z")),
    "peak",
  );
  assert.equal(
    getDeepSeekPricingPeriod(new Date("2026-12-29T04:00:00Z")),
    "off_peak",
  );
  assert.equal(
    getDeepSeekPricingPeriod(new Date("2026-12-29T05:00:00Z")),
    "off_peak",
  );
  assert.equal(
    getDeepSeekPricingPeriod(new Date("2026-12-29T06:00:00Z")),
    "peak",
  );
  assert.equal(
    getDeepSeekPricingPeriod(new Date("2026-12-29T10:00:00Z")),
    "off_peak",
  );
  assert.equal(
    getDeepSeekPricingPeriod(new Date("2026-12-27T02:00:00Z")),
    "off_peak",
  );
});

test("DeepSeek Flash 按缓存命中、未命中与输出分项估算费用", () => {
  const offPeak = estimateDeepSeekCost({
    model: "deepseek-flash",
    promptTokens: 1_000_000,
    completionTokens: 1_000_000,
    at: new Date("2026-12-29T05:00:00Z"),
  });
  assert.ok(offPeak);
  assert.equal(offPeak.amountCny, 5);
  assert.equal(offPeak.period, "off_peak");
  assert.equal(offPeak.currency, "CNY");

  const peak = estimateDeepSeekCost({
    model: "deepseek-flash",
    promptTokens: 1_000_000,
    completionTokens: 1_000_000,
    at: new Date("2026-12-29T02:00:00Z"),
  });
  assert.ok(peak);
  assert.equal(peak.amountCny, 10);
  assert.equal(peak.period, "peak");

  const cached = estimateDeepSeekCost({
    model: "deepseek-flash",
    promptTokens: 1_000_000,
    cachedTokens: 500_000,
    completionTokens: 200_000,
    at: new Date("2026-12-29T05:00:00Z"),
  });
  assert.ok(cached);
  assert.equal(cached.amountCny, 1.31);
  assert.equal(cached.cachedInputTokens, 500_000);
  assert.equal(cached.uncachedInputTokens, 500_000);
  assert.equal(cached.outputTokens, 200_000);
});

test("未知模型不伪造费用，缓存 token 不会超过 prompt token", () => {
  assert.equal(
    estimateDeepSeekCost({
      model: "unknown-model",
      promptTokens: 100,
      completionTokens: 100,
    }),
    null,
  );
  const result = estimateDeepSeekCost({
    model: "deepseek-flash",
    promptTokens: 100,
    cachedTokens: 500,
    completionTokens: 0,
    at: new Date("2026-12-29T05:00:00Z"),
  });
  assert.ok(result);
  assert.equal(result.cachedInputTokens, 100);
  assert.equal(result.uncachedInputTokens, 0);
});
