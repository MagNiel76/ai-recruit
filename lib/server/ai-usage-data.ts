if (typeof window !== "undefined") {
  throw new Error(
    "AI 用量数据模块不能在浏览器中运行。",
  );
}

import type {
  AiAttemptStatus,
  AiFeature,
} from "@/lib/ai/features";
import { query } from "./db";

type TotalsRow = {
  calls: number;
  successful_calls: number;
  attempts: number;
  failed_attempts: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_cny: string | number | null;
  avg_duration_ms: number | null;
};

export type AiUsageTotals = {
  calls: number;
  successfulCalls: number;
  attempts: number;
  failedAttempts: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostCny: number;
  avgDurationMs: number;
};

export type AiUsageFeatureRow = {
  feature: AiFeature;
  calls: number;
  successfulCalls: number;
  attempts: number;
  failedAttempts: number;
  totalTokens: number;
  estimatedCostCny: number;
};

export type AiUsageEventRow = {
  id: string;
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
  estimatedCostCny: number | null;
  pricingPeriod: "peak" | "off_peak" | null;
  durationMs: number;
  createdAt: string;
};

export type AiUsageSummary = {
  days: number;
  totals: AiUsageTotals;
  byFeature: AiUsageFeatureRow[];
  recentEvents: AiUsageEventRow[];
};

function toNumber(value: string | number | null | undefined) {
  if (value === null || value === undefined) return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function toIso(value: Date | string) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

const OPERATIONS_CTE = `
  WITH recent AS (
    SELECT *
    FROM ai_usage_events
    WHERE owner_id = $1
      AND created_at >= now() - ($2 * interval '1 day')
  ),
  operations AS (
    SELECT
      request_id,
      feature,
      bool_or(status = 'success') AS succeeded,
      count(*)::int AS attempts,
      count(*) FILTER (WHERE status <> 'success')::int AS failed_attempts,
      COALESCE(sum(prompt_tokens), 0)::bigint AS prompt_tokens,
      COALESCE(sum(completion_tokens), 0)::bigint AS completion_tokens,
      COALESCE(sum(total_tokens), 0)::bigint AS total_tokens,
      COALESCE(sum(estimated_cost_cny), 0)::numeric AS estimated_cost_cny,
      COALESCE(avg(duration_ms), 0)::float8 AS avg_duration_ms
    FROM recent
    GROUP BY request_id, feature
  )
`;

export async function getAiUsageSummary(
  ownerId: string,
  requestedDays = 30,
): Promise<AiUsageSummary> {
  const days = Number.isFinite(requestedDays)
    ? Math.min(365, Math.max(1, Math.trunc(requestedDays)))
    : 30;

  const [totalsResult, featureResult, recentResult] = await Promise.all([
    query<TotalsRow>(
      `${OPERATIONS_CTE}
       SELECT
         count(*)::int AS calls,
         count(*) FILTER (WHERE succeeded)::int AS successful_calls,
         COALESCE(sum(attempts), 0)::int AS attempts,
         COALESCE(sum(failed_attempts), 0)::int AS failed_attempts,
         COALESCE(sum(prompt_tokens), 0)::bigint AS prompt_tokens,
         COALESCE(sum(completion_tokens), 0)::bigint AS completion_tokens,
         COALESCE(sum(total_tokens), 0)::bigint AS total_tokens,
         COALESCE(sum(estimated_cost_cny), 0)::numeric AS estimated_cost_cny,
         COALESCE(avg(avg_duration_ms), 0)::float8 AS avg_duration_ms
       FROM operations`,
      [ownerId, days],
    ),
    query<{
      feature: AiFeature;
      calls: number;
      successful_calls: number;
      attempts: number;
      failed_attempts: number;
      total_tokens: number;
      estimated_cost_cny: string | number | null;
    }>(
      `${OPERATIONS_CTE}
       SELECT
         feature,
         count(*)::int AS calls,
         count(*) FILTER (WHERE succeeded)::int AS successful_calls,
         COALESCE(sum(attempts), 0)::int AS attempts,
         COALESCE(sum(failed_attempts), 0)::int AS failed_attempts,
         COALESCE(sum(total_tokens), 0)::bigint AS total_tokens,
         COALESCE(sum(estimated_cost_cny), 0)::numeric AS estimated_cost_cny
       FROM operations
       GROUP BY feature
       ORDER BY calls DESC, feature ASC`,
      [ownerId, days],
    ),
    query<{
      id: string;
      request_id: string;
      attempt_no: number;
      feature: AiFeature;
      model: string;
      status: AiAttemptStatus;
      error_code: string | null;
      prompt_tokens: number | null;
      completion_tokens: number | null;
      total_tokens: number | null;
      cached_tokens: number | null;
      estimated_cost_cny: string | number | null;
      pricing_period: "peak" | "off_peak" | null;
      duration_ms: number;
      created_at: Date;
    }>(
      `SELECT
         id, request_id, attempt_no, feature, model, status, error_code,
         prompt_tokens, completion_tokens, total_tokens, cached_tokens,
         estimated_cost_cny, pricing_period, duration_ms, created_at
       FROM ai_usage_events
       WHERE owner_id = $1
         AND created_at >= now() - ($2 * interval '1 day')
       ORDER BY created_at DESC, attempt_no DESC
       LIMIT 20`,
      [ownerId, days],
    ),
  ]);

  const totalRow = totalsResult.rows[0];
  const totals: AiUsageTotals = {
    calls: totalRow?.calls ?? 0,
    successfulCalls: totalRow?.successful_calls ?? 0,
    attempts: totalRow?.attempts ?? 0,
    failedAttempts: totalRow?.failed_attempts ?? 0,
    promptTokens: toNumber(totalRow?.prompt_tokens),
    completionTokens: toNumber(totalRow?.completion_tokens),
    totalTokens: toNumber(totalRow?.total_tokens),
    estimatedCostCny: toNumber(totalRow?.estimated_cost_cny),
    avgDurationMs: Math.round(totalRow?.avg_duration_ms ?? 0),
  };

  return {
    days,
    totals,
    byFeature: featureResult.rows.map((row) => ({
      feature: row.feature,
      calls: row.calls,
      successfulCalls: row.successful_calls,
      attempts: row.attempts,
      failedAttempts: row.failed_attempts,
      totalTokens: toNumber(row.total_tokens),
      estimatedCostCny: toNumber(row.estimated_cost_cny),
    })),
    recentEvents: recentResult.rows.map((row) => ({
      id: row.id,
      requestId: row.request_id,
      attemptNo: row.attempt_no,
      feature: row.feature,
      model: row.model,
      status: row.status,
      errorCode: row.error_code,
      promptTokens: row.prompt_tokens,
      completionTokens: row.completion_tokens,
      totalTokens: row.total_tokens,
      cachedTokens: row.cached_tokens,
      estimatedCostCny:
        row.estimated_cost_cny === null
          ? null
          : toNumber(row.estimated_cost_cny),
      pricingPeriod: row.pricing_period,
      durationMs: row.duration_ms,
      createdAt: toIso(row.created_at),
    })),
  };
}
