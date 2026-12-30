import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import pg from "pg";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
} catch {
  // 允许由环境变量注入。
}
const args = process.argv.slice(2);
const fileIndex = args.indexOf("--file");
const filePath = fileIndex >= 0 ? path.resolve(process.cwd(), args[fileIndex + 1]) : "";
const targetUrl = process.env.RESTORE_DATABASE_URL?.trim();
if (!filePath) throw new Error("缺少 --file <备份文件>。");
if (!targetUrl) throw new Error("缺少 RESTORE_DATABASE_URL（只允许测试/恢复库）。");
if (!args.includes("--confirm")) {
  throw new Error("恢复会覆盖目标库，请显式传入 --confirm。");
}
const target = new URL(targetUrl);
const targetDb = decodeURIComponent(target.pathname.replace(/^\//, ""));
if (!/test|restore/i.test(targetDb)) {
  throw new Error("恢复目标数据库名必须包含 test 或 restore，拒绝覆盖业务库。");
}
if (process.env.DATABASE_URL?.trim() === targetUrl) {
  throw new Error("RESTORE_DATABASE_URL 不能与 DATABASE_URL 相同。");
}
const backup = JSON.parse(await fs.readFile(filePath, "utf8"));
if (backup?.format !== "ai-recruit-json-v1" || typeof backup.tables !== "object") {
  throw new Error("备份文件格式不受支持。");
}

const migrated = spawnSync(
  process.execPath,
  [path.join(process.cwd(), "scripts", "db-migrate.mjs")],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: targetUrl,
      MIGRATION_DATABASE_URL: targetUrl,
    },
    stdio: "inherit",
    windowsHide: true,
  },
);
if (migrated.status !== 0) throw new Error("恢复目标库迁移失败。");

const sslEnabled = process.env.DATABASE_SSL?.trim().toLowerCase() === "true";
const client = new pg.Client({
  connectionString: targetUrl,
  ssl: sslEnabled
    ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false" }
    : undefined,
  application_name: "ai-recruit-restore",
});
await client.connect();
try {
  const tables = Object.keys(backup.tables);
  await client.query("BEGIN");
  await client.query("SET LOCAL session_replication_role = 'replica'");
  if (tables.length > 0) {
    await client.query(
      `TRUNCATE TABLE ${tables.map((table) => `"${table.replaceAll('"', '""')}"`).join(", ")} CASCADE`,
    );
  }
  for (const table of tables) {
    const rows = backup.tables[table];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    await client.query(
      `INSERT INTO "${table.replaceAll('"', '""')}"
       SELECT * FROM jsonb_populate_recordset(NULL::"${table.replaceAll('"', '""')}", $1::jsonb)`,
      [JSON.stringify(rows)],
    );
  }
  await client.query("COMMIT");
  const mismatches = [];
  for (const table of tables) {
    const result = await client.query(
      `SELECT count(*)::int AS count FROM "${table.replaceAll('"', '""')}"`,
    );
    const actual = result.rows[0]?.count ?? 0;
    const expected = backup.counts[table] ?? 0;
    if (actual !== expected) mismatches.push({ table, expected, actual });
  }
  console.log(
    JSON.stringify(
      {
        restoredTo: targetDb,
        tables: tables.length,
        mismatches,
        allCountsMatched: mismatches.length === 0,
      },
      null,
      2,
    ),
  );
  if (mismatches.length > 0) process.exitCode = 1;
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
