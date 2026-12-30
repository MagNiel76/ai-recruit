import fs from "node:fs/promises";
import net from "node:net";
import path from "node:path";

import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const { Client } = pg;

export const DESKTOP_DB_USER = "ai_recruit";
export const DESKTOP_DB_NAME = "ai_recruit_desktop";

export function safeDatabaseName(name) {
  if (!/^[a-z0-9_]{1,48}$/i.test(name)) {
    throw new Error(`数据库名不符合安全要求：${name}`);
  }
  return name;
}

export function quoteIdentifier(client, name) {
  return client.escapeIdentifier(name);
}

export function buildDatabaseUrl({ port, password, database = DESKTOP_DB_NAME, user = DESKTOP_DB_USER }) {
  const encodedUser = encodeURIComponent(user);
  const encodedPassword = encodeURIComponent(password);
  return `postgresql://${encodedUser}:${encodedPassword}@127.0.0.1:${port}/${database}`;
}

export function adminUrlFrom(databaseUrl) {
  const url = new URL(databaseUrl);
  url.pathname = "/postgres";
  return url.toString();
}

export async function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

function connectionOptions({ port, password, database, user = DESKTOP_DB_USER }) {
  return {
    host: "127.0.0.1",
    port,
    user,
    password,
    database,
    connectionTimeoutMillis: 3_000,
  };
}

export async function ensureDatabase({ port, password, database = DESKTOP_DB_NAME }) {
  const client = new Client(connectionOptions({ port, password, database: "postgres" }));
  await client.connect();
  try {
    const existing = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${quoteIdentifier(client, safeDatabaseName(database))}`);
    }
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function startLocalPostgres({
  dataDir,
  password,
  database = DESKTOP_DB_NAME,
  tempDir,
  onLog,
  onError,
}) {
  await fs.mkdir(dataDir, { recursive: true });
  if (tempDir) await fs.mkdir(tempDir, { recursive: true });
  const previousTemp = process.env.TEMP;
  const previousTmp = process.env.TMP;
  if (tempDir) {
    process.env.TEMP = tempDir;
    process.env.TMP = tempDir;
  }
  let initialized = await fs
    .access(path.join(dataDir, "PG_VERSION"))
    .then(() => true)
    .catch(() => false);
  let lastError = null;
  try {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const port = await findFreePort();
      const embedded = new EmbeddedPostgres({
        databaseDir: dataDir,
        port,
        user: DESKTOP_DB_USER,
        password,
        authMethod: "scram-sha-256",
        persistent: true,
        autoRehydrateSymlinks: true,
        postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
        onLog: (message) => {
          if (onLog && typeof message === "string") onLog(message);
        },
        onError: (message) => {
          if (onError) onError(message);
        },
      });
      try {
        if (!initialized) {
          await embedded.initialise();
          initialized = true;
        }
        await embedded.start();
        await ensureDatabase({ port, password, database });
        return {
          embedded,
          port,
          database,
          databaseUrl: buildDatabaseUrl({ port, password, database }),
        };
      } catch (error) {
        lastError = error;
        await embedded.stop().catch(() => undefined);
        if (attempt < 5) {
          onLog?.(`[desktop] PostgreSQL 启动失败，重试端口（${attempt}/5）：${error instanceof Error ? error.message : "unknown"}`);
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error("无法启动本地 PostgreSQL。");
  } finally {
    // 临时目录只为 embedded-postgres 的本地认证文件服务，方法结束时恢复。
    if (tempDir) {
      if (previousTemp === undefined) delete process.env.TEMP;
      else process.env.TEMP = previousTemp;
      if (previousTmp === undefined) delete process.env.TMP;
      else process.env.TMP = previousTmp;
    }
  }
}

export async function stopLocalPostgres(embedded) {
  if (!embedded) return;
  await embedded.stop().catch((error) => {
    console.error("[desktop] PostgreSQL 停止失败：", error instanceof Error ? error.message : "unknown error");
  });
}

async function listMigrationFiles(migrationsDir) {
  const entries = await fs.readdir(migrationsDir);
  return entries.filter((file) => file.endsWith(".sql")).sort();
}

async function ensureMigrationTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

export async function getPendingMigrations(databaseUrl, migrationsDir) {
  const files = await listMigrationFiles(migrationsDir);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const exists = await client.query("SELECT to_regclass('public.schema_migrations') AS name");
    if (!exists.rows[0]?.name) return files;
    const applied = await client.query("SELECT filename FROM schema_migrations");
    const appliedSet = new Set(applied.rows.map((row) => row.filename));
    return files.filter((file) => !appliedSet.has(file));
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function runMigrations(databaseUrl, migrationsDir, onLog) {
  const files = await listMigrationFiles(migrationsDir);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const applied = [];
  try {
    await ensureMigrationTable(client);
    for (const filename of files) {
      const already = await client.query("SELECT 1 FROM schema_migrations WHERE filename = $1", [filename]);
      if (already.rowCount > 0) continue;
      const sql = await fs.readFile(path.join(migrationsDir, filename), "utf8");
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
      applied.push(filename);
      onLog?.(`[desktop] 已应用迁移 ${filename}`);
    }
  } finally {
    await client.end().catch(() => undefined);
  }
  return applied;
}

export async function terminateDatabaseConnections(adminUrl, database) {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [safeDatabaseName(database)],
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function createDatabase(adminUrl, name) {
  const database = safeDatabaseName(name);
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query(`CREATE DATABASE ${quoteIdentifier(client, database)}`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function dropDatabase(adminUrl, name) {
  const database = safeDatabaseName(name);
  await terminateDatabaseConnections(adminUrl, database);
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(client, database)}`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function renameDatabase(adminUrl, from, to) {
  const fromName = safeDatabaseName(from);
  const toName = safeDatabaseName(to);
  await terminateDatabaseConnections(adminUrl, fromName);
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query(
      `ALTER DATABASE ${quoteIdentifier(client, fromName)} RENAME TO ${quoteIdentifier(client, toName)}`,
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function probePostgres({ port, password, database = DESKTOP_DB_NAME }) {
  const client = new Client(connectionOptions({ port, password, database }));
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
