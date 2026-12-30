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
const daysIndex = args.indexOf("--days");
const requested = daysIndex >= 0 ? Number(args[daysIndex + 1]) : 30;
const days = Number.isFinite(requested)
  ? Math.min(365, Math.max(1, Math.trunc(requested)))
  : 30;
const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  const totals = await client.query(
    `SELECT event_name, count(*)::int AS events,
            count(DISTINCT COALESCE(user_id::text, subject_ref, visitor_id))::int AS actors
     FROM product_events
     WHERE created_at >= now() - ($1 * interval '1 day')
     GROUP BY event_name
     ORDER BY events DESC`,
    [days],
  );
  const daily = await client.query(
    `SELECT to_char(created_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD') AS day,
            event_name, count(*)::int AS events
     FROM product_events
     WHERE created_at >= now() - ($1 * interval '1 day')
     GROUP BY day, event_name
     ORDER BY day DESC, event_name`,
    [days],
  );
  const summary = {
    windowDays: days,
    generatedAt: new Date().toISOString(),
    totals: totals.rows.map((row) => ({
      eventName: row.event_name,
      events: Number(row.events),
      actors: Number(row.actors),
    })),
    daily: daily.rows.map((row) => ({
      day: row.day,
      eventName: row.event_name,
      events: Number(row.events),
    })),
  };
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await client.end();
}
