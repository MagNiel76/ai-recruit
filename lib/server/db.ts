if (typeof window !== "undefined") {
  throw new Error(
    "数据库模块不能在浏览器中运行，请只在服务端代码中引用。",
  );
}

import pg, {
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from "pg";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL 尚未配置。");
    this.name = "DatabaseNotConfiguredError";
  }
}

const dbGlobal = globalThis as unknown as {
  __aiRecruitPool?: pg.Pool;
};

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPool(): pg.Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new DatabaseNotConfiguredError();
  }

  if (!dbGlobal.__aiRecruitPool) {
    const poolMax = Number(process.env.DB_POOL_MAX);
    const connectTimeout = Number(process.env.DB_CONNECTION_TIMEOUT_MS);
    const idleTimeout = Number(process.env.DB_IDLE_TIMEOUT_MS);
    const sslEnabled = process.env.DATABASE_SSL?.trim().toLowerCase() === "true";
    dbGlobal.__aiRecruitPool = new pg.Pool({
      connectionString,
      max: Number.isFinite(poolMax) ? Math.min(50, Math.max(1, Math.trunc(poolMax))) : 10,
      idleTimeoutMillis: Number.isFinite(idleTimeout)
        ? Math.max(5_000, Math.trunc(idleTimeout))
        : 30_000,
      connectionTimeoutMillis: Number.isFinite(connectTimeout)
        ? Math.max(1_000, Math.min(30_000, Math.trunc(connectTimeout)))
        : 5_000,
      ssl: sslEnabled
        ? {
            rejectUnauthorized:
              process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false",
          }
        : undefined,
      application_name: "ai-recruit",
    });
    dbGlobal.__aiRecruitPool.on("error", (error) => {
      console.error("PostgreSQL pool error:", error.name);
    });
  }

  return dbGlobal.__aiRecruitPool;
}

export function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, [...params]);
}

export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function isPgError(
  error: unknown,
  code: string,
): error is { code: string; constraint?: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}
