import path from "node:path";
import process from "node:process";

import pg from "pg";

const root = process.cwd();
if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile(path.join(root, ".env.local"));
  } catch {
    throw new Error("缺少 DATABASE_URL。");
  }
}
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL 未配置。");

const args = process.argv.slice(2);
const daysIndex = args.indexOf("--days");
const requestedDays = daysIndex >= 0 ? Number(args[daysIndex + 1]) : 30;
const days = Number.isFinite(requestedDays)
  ? Math.min(365, Math.max(1, Math.trunc(requestedDays)))
  : 30;

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  const reconciliation = await client.query(
    `WITH usage AS (
       SELECT request_id,
              COALESCE(sum(estimated_cost_cny), 0)::numeric AS usage_cost,
              count(*)::int AS attempts
       FROM ai_usage_events
       WHERE created_at >= now() - ($1 * interval '1 day')
       GROUP BY request_id
     )
     SELECT r.request_id, r.status, r.feature_code,
            r.actual_cost_cny, u.usage_cost, u.attempts,
            COALESCE(r.actual_cost_cny, 0) - COALESCE(u.usage_cost, 0) AS diff
     FROM ai_quota_reservations r
     LEFT JOIN usage u ON u.request_id = r.request_id
     WHERE r.created_at >= now() - ($1 * interval '1 day')
       AND r.status IN ('settled', 'released', 'expired')`,
    [days],
  );
  const tolerance = 0.00000001;
  const mismatches = reconciliation.rows.filter(
    (row) =>
      row.actual_cost_cny === null ||
      Math.abs(Number(row.diff)) > tolerance,
  );
  const pricedVersions = await client.query(
    `SELECT COALESCE(price_version, 'unknown') AS version,
            count(*)::int AS attempts
     FROM ai_usage_events
     WHERE created_at >= now() - ($1 * interval '1 day')
     GROUP BY COALESCE(price_version, 'unknown')
     ORDER BY attempts DESC`,
    [days],
  );
  const activePrice = await client.query(
    `SELECT version FROM ai_price_versions WHERE active = true LIMIT 1`,
  );
  const summary = {
    windowDays: days,
    completedReservations: reconciliation.rowCount ?? 0,
    mismatchCount: mismatches.length,
    activePriceVersion: activePrice.rows[0]?.version ?? null,
    tolerances: { estimatedCostAbsolute: tolerance },
    priceVersions: pricedVersions.rows.map((row) => ({
      version: row.version,
      attempts: Number(row.attempts),
    })),
    sampleMismatches: mismatches.slice(0, 10).map((row) => ({
      requestId: row.request_id,
      status: row.status,
      featureCode: row.feature_code,
      actualCostCny: row.actual_cost_cny,
      usageCostCny: row.usage_cost,
      diff: row.diff,
    })),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (mismatches.length > 0) process.exitCode = 1;
} finally {
  await client.end();
}
