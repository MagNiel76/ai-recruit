import path from "node:path";
import process from "node:process";

import pg from "pg";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
} catch {
  // 生产环境可直接注入 DATABASE_URL。
}
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL 未配置。");
const args = process.argv.slice(2);
const planIndex = args.indexOf("--plan");
const pointsIndex = args.indexOf("--monthly-points");
const planCode = planIndex >= 0 ? args[planIndex + 1] : "beta_trial";
const requestedPoints = pointsIndex >= 0 ? Number(args[pointsIndex + 1]) : null;
const sslEnabled = process.env.DATABASE_SSL?.trim().toLowerCase() === "true";
const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: sslEnabled
    ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false" }
    : undefined,
});
await client.connect();
try {
  if (requestedPoints !== null) {
    if (!args.includes("--confirm")) {
      throw new Error("修改体验额度需要显式传入 --confirm。");
    }
    if (!Number.isInteger(requestedPoints) || requestedPoints < 1 || requestedPoints > 100_000) {
      throw new Error("--monthly-points 必须是 1 到 100000 的整数。");
    }
    const updated = await client.query(
      `UPDATE plans SET monthly_points = $1, updated_at = now()
       WHERE code = $2 RETURNING code`,
      [requestedPoints, planCode],
    );
    if (!updated.rows[0]) throw new Error("套餐不存在。");
    console.log(JSON.stringify({ updated: { planCode, monthlyPoints: requestedPoints } }));
  }
  const plans = await client.query(
    `SELECT code, name, audience, price_cents, billing_period_days,
            monthly_points, status, is_default
     FROM plans ORDER BY is_default DESC, code`,
  );
  const prices = await client.query(
    `SELECT feature_code, points, version, max_output_tokens, max_estimated_cost_cny
     FROM ai_feature_prices ORDER BY feature_code`,
  );
  console.log(
    JSON.stringify(
      {
        plans: plans.rows,
        featurePrices: prices.rows,
        note: "修改套餐点数只影响之后的新发放；已发放点数批次不被追溯改写。",
      },
      null,
      2,
    ),
  );
} finally {
  await client.end();
}
