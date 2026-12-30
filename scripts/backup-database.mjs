import fs from "node:fs/promises";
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
const outputIndex = args.indexOf("--output");
const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const outputPath = path.resolve(
  process.cwd(),
  outputIndex >= 0
    ? args[outputIndex + 1]
    : path.join("backups", `ai-recruit-${stamp}.json`),
);

const sourceUrl = new URL(databaseUrl);
const sslEnabled = process.env.DATABASE_SSL?.trim().toLowerCase() === "true";
const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: sslEnabled
    ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false" }
    : undefined,
  application_name: "ai-recruit-backup",
});

await client.connect();
try {
  const tablesResult = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
  );
  const tables = tablesResult.rows.map((row) => row.table_name);
  const backup = {
    format: "ai-recruit-json-v1",
    createdAt: new Date().toISOString(),
    sourceDatabase: decodeURIComponent(sourceUrl.pathname.replace(/^\//, "")),
    tables: {},
    counts: {},
  };
  for (const table of tables) {
    if (table === "schema_migrations") continue;
    const data = await client.query(
      `SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb) AS rows
       FROM "${table.replaceAll('"', '""')}" t`,
    );
    const rows = data.rows[0]?.rows ?? [];
    backup.tables[table] = rows;
    backup.counts[table] = Array.isArray(rows) ? rows.length : 0;
  }
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(backup), {
    encoding: "utf8",
    mode: 0o600,
  });
  const bytes = (await fs.stat(outputPath)).size;
  console.log(
    JSON.stringify({
      backupFile: outputPath,
      sourceDatabase: backup.sourceDatabase,
      tables: Object.keys(backup.tables).length,
      rows: Object.values(backup.counts).reduce((sum, count) => sum + count, 0),
      bytes,
      note: "JSON 逻辑备份包含业务字段与 bytea 的 PostgreSQL 十六进制文本表示；大型生产库优先使用数据库服务商快照/PITR，并定期做本备份的恢复演练。",
    }),
  );
} finally {
  await client.end();
}
