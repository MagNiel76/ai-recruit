import path from "node:path";
import process from "node:process";

import { releaseExpiredReservations } from "../lib/server/commercial";
import { getPool, query } from "../lib/server/db";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
} catch {
  // 生产环境通常直接注入环境变量。
}

async function main() {
  try {
    const result = await releaseExpiredReservations(200);
    console.log(`[commercial] 已释放过期预占：${result.released} 条`);
    const cleaned = await query(
      "DELETE FROM rate_limit_buckets WHERE expires_at < now()",
    );
    console.log(`[security] 已清理过期限流窗口：${cleaned.rowCount ?? 0} 条`);
  } finally {
    await getPool().end().catch(() => undefined);
  }
}

main().catch((error) => {
  console.error(
    "[commercial] 维护失败：",
    error instanceof Error ? error.message : "unknown error",
  );
  process.exitCode = 1;
});
