import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

import pg from "pg";

const root = process.cwd();
if (!process.env.TEST_DATABASE_URL) {
  try {
    process.loadEnvFile(path.join(root, ".env.local"));
  } catch {
    throw new Error("未找到 .env.local，无法读取 TEST_DATABASE_URL。");
  }
}

const testUrl = process.env.TEST_DATABASE_URL?.trim();
if (!testUrl) {
  throw new Error(
    "TEST_DATABASE_URL 未配置。请在 .env.local 中设置独立测试数据库，例如与 DATABASE_URL 相同主机、数据库名以 _test 结尾。",
  );
}

let parsed;
let appDatabase = "";
try {
  parsed = new URL(testUrl);
  const appUrl = process.env.DATABASE_URL?.trim();
  if (appUrl) {
    appDatabase = new URL(appUrl).pathname.replace(/^\//, "");
  }
} catch {
  throw new Error("TEST_DATABASE_URL 不是有效的 PostgreSQL 连接串。");
}
const testDatabase = parsed.pathname.replace(/^\//, "");
if (!testDatabase || !/^[a-z0-9_]+$/i.test(testDatabase)) {
  throw new Error("测试数据库名只能包含字母、数字和下划线。");
}
if (!/test/i.test(testDatabase)) {
  throw new Error("拒绝运行：测试数据库名必须包含 test，避免误用业务库。");
}
if (appDatabase && appDatabase === testDatabase) {
  throw new Error("拒绝运行：TEST_DATABASE_URL 不能与应用 DATABASE_URL 使用同一个数据库。");
}
if (
  appDatabase &&
  parsed.hostname === new URL(process.env.DATABASE_URL).hostname &&
  parsed.port === new URL(process.env.DATABASE_URL).port &&
  appDatabase === testDatabase
) {
  throw new Error("拒绝运行：测试数据库与业务数据库相同。");
}

const maintenanceUrl = new URL(testUrl);
maintenanceUrl.pathname = "/postgres";
const client = new pg.Client({ connectionString: maintenanceUrl.toString() });
await client.connect();
try {
  const existing = await client.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [testDatabase],
  );
  if (!existing.rowCount) {
    await client.query(`CREATE DATABASE "${testDatabase}"`);
    console.log(`[test-db] 已创建独立测试数据库 ${testDatabase}`);
  } else {
    console.log(`[test-db] 使用现有独立测试数据库 ${testDatabase}`);
  }
} finally {
  await client.end();
}

const migration = spawnSync(
  process.execPath,
  [path.join(root, "scripts", "db-migrate.mjs")],
  {
    cwd: root,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "inherit",
    windowsHide: true,
  },
);
if (migration.status !== 0) {
  throw new Error("测试数据库迁移失败。");
}
