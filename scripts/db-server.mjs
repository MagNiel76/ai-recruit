import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const { Client } = pg;
const root = process.cwd();

try {
  process.loadEnvFile(path.join(root, ".env.local"));
} catch {
  throw new Error("未找到 .env.local，无法读取 DATABASE_URL。");
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("DATABASE_URL 未配置。");
}

let parsedUrl;
try {
  parsedUrl = new URL(databaseUrl);
} catch {
  throw new Error("DATABASE_URL 不是有效的 PostgreSQL 连接串。");
}

const localHosts = new Set(["127.0.0.1", "localhost"]);
if (!localHosts.has(parsedUrl.hostname)) {
  throw new Error("db:start 只启动本机开发数据库；外部数据库请直接运行 db:migrate。");
}

const port = Number(parsedUrl.port || "5432");
const user = decodeURIComponent(parsedUrl.username);
const password = decodeURIComponent(parsedUrl.password);
const database = decodeURIComponent(parsedUrl.pathname.replace(/^\//, ""));

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("DATABASE_URL 中的端口无效。");
}
if (!user || !password || !database) {
  throw new Error("DATABASE_URL 必须包含用户名、密码和数据库名称。");
}

const dataDir = path.join(root, ".data", "postgres");
await fs.mkdir(path.dirname(dataDir), { recursive: true });

function connectionOptions(targetDatabase) {
  return {
    host: "127.0.0.1",
    port,
    user,
    password,
    database: targetDatabase,
    connectionTimeoutMillis: 2_000,
  };
}

async function isReady() {
  const client = new Client(connectionOptions("postgres"));
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function ensureDatabase() {
  const client = new Client(connectionOptions("postgres"));
  await client.connect();
  try {
    const existing = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [database],
    );
    if (existing.rowCount === 0) {
      await client.query(
        `CREATE DATABASE ${client.escapeIdentifier(database)}`,
      );
      console.log(`[db] 已创建数据库 ${database}`);
    }
  } finally {
    await client.end();
  }
}

const embedded = new EmbeddedPostgres({
  databaseDir: dataDir,
  port,
  user,
  password,
  authMethod: "scram-sha-256",
  persistent: true,
  autoRehydrateSymlinks: true,
  postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
  onLog: (message) => {
    if (
      typeof message === "string" &&
      message.includes("database system is ready to accept connections")
    ) {
      console.log("[db] PostgreSQL 已就绪");
    }
  },
  onError: (message) => {
    const text =
      message instanceof Error
        ? message.message
        : String(message ?? "unknown PostgreSQL error");
    console.error(
      `[db] PostgreSQL 错误：${text.slice(0, 400)}`,
    );
  },
});

if (await isReady()) {
  await ensureDatabase();
  console.log(
    `[db] 本机 PostgreSQL 已在运行：127.0.0.1:${port}/${database}`,
  );
  process.exit(0);
}

const alreadyInitialized = await fs
  .access(path.join(dataDir, "PG_VERSION"))
  .then(() => true)
  .catch(() => false);

if (!alreadyInitialized) {
  console.log("[db] 首次初始化本地 PostgreSQL 集群…");
  await embedded.initialise();
}

console.log(
  `[db] 启动 embedded PostgreSQL：127.0.0.1:${port}/${database}`,
);
await embedded.start();
await ensureDatabase();
console.log("[db] 本地数据库连接已就绪，按 Ctrl+C 安全停止。");

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`[db] 收到 ${signal}，正在停止 PostgreSQL…`);
  try {
    await embedded.stop();
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await new Promise(() => {});
