import path from "node:path";
import process from "node:process";

import pg from "pg";

const root = process.cwd();
if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile(path.join(root, ".env.local"));
  } catch {
    throw new Error("未找到 .env.local，无法读取 DATABASE_URL。");
  }
}

function readNumber(name, fallback) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const args = process.argv.slice(2);
const hoursArgIndex = args.indexOf("--hours");
const requestedHours =
  hoursArgIndex >= 0 ? Number(args[hoursArgIndex + 1]) : readNumber("AI_ALERT_WINDOW_HOURS", 24);
const hours = Math.min(720, Math.max(1, Math.trunc(Number.isFinite(requestedHours) ? requestedHours : 24)));
const minimumAttempts = Math.max(0, readNumber("AI_ALERT_MIN_ATTEMPTS", 5));
const failureRateThreshold = Math.min(
  1,
  Math.max(0, readNumber("AI_ALERT_FAILURE_RATE", 0.25)),
);
const costThreshold = process.env.AI_ALERT_COST_CNY
  ? Number(process.env.AI_ALERT_COST_CNY)
  : null;
const alertWebhookUrl = process.env.AI_ALERT_WEBHOOK_URL?.trim() || "";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL 未配置。");

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  const result = await client.query(
    `WITH recent AS (
       SELECT *
       FROM ai_usage_events
       WHERE created_at >= now() - ($1 * interval '1 hour')
     ),
     operations AS (
       SELECT
         request_id,
         feature,
         bool_or(status = 'success') AS succeeded,
         count(*)::int AS attempts,
         count(*) FILTER (WHERE status <> 'success')::int AS failed_attempts,
         COALESCE(sum(total_tokens), 0)::bigint AS total_tokens,
         COALESCE(sum(estimated_cost_cny), 0)::numeric AS estimated_cost_cny
       FROM recent
       GROUP BY request_id, feature
     )
     SELECT
       (SELECT count(*)::int FROM operations) AS calls,
       (SELECT count(*)::int FROM operations WHERE succeeded) AS successful_calls,
       (SELECT COALESCE(sum(attempts), 0)::int FROM operations) AS attempts,
       (SELECT COALESCE(sum(failed_attempts), 0)::int FROM operations) AS failed_attempts,
       (SELECT COALESCE(sum(total_tokens), 0)::bigint FROM operations) AS total_tokens,
       (SELECT COALESCE(sum(estimated_cost_cny), 0)::numeric FROM operations) AS estimated_cost_cny`,
    [hours],
  );
  const features = await client.query(
    `WITH recent AS (
       SELECT *
       FROM ai_usage_events
       WHERE created_at >= now() - ($1 * interval '1 hour')
     ),
     operations AS (
       SELECT
         request_id,
         feature,
         bool_or(status = 'success') AS succeeded,
         count(*)::int AS attempts,
         count(*) FILTER (WHERE status <> 'success')::int AS failed_attempts,
         COALESCE(sum(total_tokens), 0)::bigint AS total_tokens,
         COALESCE(sum(estimated_cost_cny), 0)::numeric AS estimated_cost_cny
       FROM recent
       GROUP BY request_id, feature
     )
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
     ORDER BY estimated_cost_cny DESC, calls DESC`,
    [hours],
  );
  const row = result.rows[0];
  const attempts = Number(row.attempts);
  const failedAttempts = Number(row.failed_attempts);
  const failureRate = attempts > 0 ? failedAttempts / attempts : 0;
  const estimatedCost = Number(row.estimated_cost_cny);
  const alerts = [];
  if (attempts >= minimumAttempts && failureRate > failureRateThreshold) {
    alerts.push(
      `尝试失败率 ${(failureRate * 100).toFixed(1)}% 超过阈值 ${(failureRateThreshold * 100).toFixed(1)}%`,
    );
  }
  if (
    costThreshold !== null &&
    Number.isFinite(costThreshold) &&
    estimatedCost > costThreshold
  ) {
    alerts.push(
      `估算费用 ¥${estimatedCost.toFixed(4)} 超过阈值 ¥${costThreshold.toFixed(4)}`,
    );
  }

  const report = {
    windowHours: hours,
    calls: Number(row.calls),
    successfulCalls: Number(row.successful_calls),
    attempts,
    failedAttempts,
    attemptFailureRate: Number(failureRate.toFixed(4)),
    totalTokens: Number(row.total_tokens),
    estimatedCostCny: Number(estimatedCost.toFixed(4)),
    thresholds: {
      minimumAttempts,
      failureRate: failureRateThreshold,
      costCny: Number.isFinite(costThreshold) ? costThreshold : null,
    },
    alerts,
    byFeature: features.rows.map((item) => ({
      feature: item.feature,
      calls: Number(item.calls),
      successfulCalls: Number(item.successful_calls),
      attempts: Number(item.attempts),
      failedAttempts: Number(item.failed_attempts),
      totalTokens: Number(item.total_tokens),
      estimatedCostCny: Number(Number(item.estimated_cost_cny).toFixed(4)),
    })),
  };

  async function sendAlertWebhook() {
    if (!alertWebhookUrl || alerts.length === 0) return;
    try {
      const parsed = new URL(alertWebhookUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new Error("invalid_protocol");
      }
      const response = await fetch(alertWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "ai_usage_alert",
          generatedAt: new Date().toISOString(),
          windowHours: hours,
          calls: report.calls,
          attempts: report.attempts,
          failedAttempts: report.failedAttempts,
          attemptFailureRate: report.attemptFailureRate,
          estimatedCostCny: report.estimatedCostCny,
          alerts: report.alerts,
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) {
        console.error(`[ai-usage] webhook 返回 HTTP ${response.status}`);
      }
    } catch (error) {
      console.error(
        "[ai-usage] webhook 发送失败：",
        error instanceof Error ? error.name : "unknown error",
      );
    }
  }

  if (args.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `[ai-usage] ${hours}h calls=${report.calls} successful=${report.successfulCalls} attempts=${attempts} failedAttempts=${failedAttempts} failureRate=${(failureRate * 100).toFixed(1)}% tokens=${report.totalTokens} estimatedCost=¥${report.estimatedCostCny}`,
    );
    for (const feature of report.byFeature) {
      console.log(
        `  ${feature.feature}: calls=${feature.calls} attempts=${feature.attempts} failed=${feature.failedAttempts} tokens=${feature.totalTokens} cost=¥${feature.estimatedCostCny}`,
      );
    }
    if (alerts.length > 0) {
      for (const alert of alerts) console.log(`[ai-usage][ALERT] ${alert}`);
    } else {
      console.log("[ai-usage] no alert");
    }
  }
  if (alerts.length > 0) {
    await sendAlertWebhook();
    process.exitCode = 1;
  }
} finally {
  await client.end();
}
