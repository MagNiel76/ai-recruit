import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import pg from "pg";

const { Pool } = pg;
const root = process.cwd();

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile(path.join(root, ".env.local"));
  } catch {
    throw new Error("未找到 .env.local，无法读取 DATABASE_URL。");
  }
}

const databaseUrl =
  process.env.MIGRATION_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("DATABASE_URL 未配置。");
}

const sslEnabled = process.env.DATABASE_SSL?.trim().toLowerCase() === "true";
const pool = new Pool({
  connectionString: databaseUrl,
  max: 1,
  connectionTimeoutMillis: 5_000,
  ssl: sslEnabled
    ? {
        rejectUnauthorized:
          process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false",
      }
    : undefined,
});

try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const migrationDir = path.join(root, "db", "migrations");
  const files = (await fs.readdir(migrationDir))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const filename of files) {
    const already = await pool.query(
      "SELECT 1 FROM schema_migrations WHERE filename = $1",
      [filename],
    );
    if (already.rowCount && already.rowCount > 0) {
      console.log(`[migrate] 已应用 ${filename}`);
      continue;
    }

    const sql = await fs.readFile(
      path.join(migrationDir, filename),
      "utf8",
    );
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1)",
        [filename],
      );
      await client.query("COMMIT");
      console.log(`[migrate] 已应用 ${filename}`);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  console.log("[migrate] 数据库结构已是最新。");
} catch (error) {
  console.error(
    `[migrate] 失败：${error instanceof Error ? error.message : "unknown error"}`,
  );
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => undefined);
}
