import { spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import pg from "pg";

const root = process.cwd();
try {
  process.loadEnvFile(path.join(root, ".env.local"));
} catch {
  // 允许由部署环境直接注入。
}

const testUrlText = process.env.TEST_DATABASE_URL?.trim();
if (!testUrlText) throw new Error("缺少 TEST_DATABASE_URL，拒绝在业务库做演练。");
const testUrl = new URL(testUrlText);
const businessUrl = process.env.DATABASE_URL?.trim();
if (businessUrl && businessUrl === testUrlText) {
  throw new Error("TEST_DATABASE_URL 不能与业务 DATABASE_URL 相同。");
}
const sourceDb = decodeURIComponent(testUrl.pathname.replace(/^\//, ""));
if (!/test/i.test(sourceDb)) {
  throw new Error("备份恢复演练只允许在数据库名包含 test 的测试库进行。");
}

const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const tempDb = `${sourceDb}_restore_${randomBytes(3).toString("hex")}`;
if (!/^[a-z0-9_]+$/i.test(tempDb) || tempDb.length > 60) {
  throw new Error("临时数据库名不符合安全要求。");
}
const tempUrl = new URL(testUrlText);
tempUrl.pathname = `/${tempDb}`;
const resultsDir = path.join(root, "test-results");
fs.mkdirSync(resultsDir, { recursive: true });
const backupPath = path.join(resultsDir, `backup-restore-drill-${stamp}.json`);

const source = new pg.Client({ connectionString: testUrlText });
const admin = new pg.Client({
  connectionString: (() => {
    const url = new URL(testUrlText);
    url.pathname = "/postgres";
    return url.toString();
  })(),
});
let tempClient = null;
let drillUser = null;
let tempCreated = false;
let exitCode = 0;

async function cleanupSource() {
  if (!drillUser) return;
  const client = new pg.Client({ connectionString: testUrlText });
  await client.connect();
  try {
    const subject = createHash("sha256").update(drillUser.id).digest("hex");
    await client.query("BEGIN");
    await client.query("SET LOCAL app.allow_financial_delete = 'on'");
    await client.query(
      "DELETE FROM audit_logs WHERE actor_user_id = $1::uuid OR target_id = $2::text",
      [drillUser.id, drillUser.id],
    );
    await client.query("DELETE FROM ai_usage_events WHERE owner_id = $1", [drillUser.id]);
    await client.query("DELETE FROM ai_credit_transactions WHERE user_id = $1 OR subject_ref = $2", [drillUser.id, subject]);
    await client.query("DELETE FROM ai_credit_lots WHERE user_id = $1 OR subject_ref = $2", [drillUser.id, subject]);
    await client.query("DELETE FROM feedback_submissions WHERE user_id = $1 OR subject_ref = $2", [drillUser.id, subject]);
    await client.query("DELETE FROM ai_quota_reservations WHERE user_id = $1 OR subject_ref = $2", [drillUser.id, subject]);
    await client.query("DELETE FROM users WHERE id = $1", [drillUser.id]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function main() {
  try {
  await source.connect();
  await admin.connect();

  drillUser = {
    id: randomUUID(),
    email: `qa+backup-drill-${stamp}-${randomBytes(2).toString("hex")}@qa.invalid`,
  };
  await source.query(
    `INSERT INTO users (id, email, password_hash, name, role)
     VALUES ($1, $2, $3, '备份演练临时用户', 'seeker')`,
    [drillUser.id, drillUser.email, "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid"],
  );
  await source.query(
    `INSERT INTO admin_memberships (user_id, role, status)
     VALUES ($1, 'support', 'active')`,
    [drillUser.id],
  );
  const subject = createHash("sha256").update(drillUser.id).digest("hex");
  await source.query(
    `INSERT INTO feedback_submissions (
       user_id, subject_ref, role, category, rating, message, status
     )
     VALUES ($1, $2, 'seeker', 'other', 5, '备份恢复演练临时反馈', 'new')`,
    [drillUser.id, subject],
  );
  await source.query(
    `INSERT INTO ai_credit_lots (
       user_id, subject_ref, source_type, source_ref, idempotency_key,
       points_total, points_remaining, status, note
     )
     VALUES ($1, $2, 'trial', $3, $4, 7, 7, 'active', '备份恢复演练临时点数')`,
    [drillUser.id, subject, `backup-drill-${stamp}`, `backup-drill:${stamp}:${drillUser.id}`],
  );
  await source.query(
    `INSERT INTO ai_credit_transactions (
       user_id, subject_ref, type, points_delta, idempotency_key,
       actor_type, note
     )
     VALUES ($1, $2, 'grant', 7, $3, 'system', '备份恢复演练临时流水')`,
    [drillUser.id, subject, `backup-drill-tx:${stamp}:${drillUser.id}`],
  );
  await source.query(
    `INSERT INTO ai_usage_events (
       owner_id, request_id, attempt_no, feature, model, status,
       duration_ms, error_code
     )
     VALUES ($1, $2, 1, 'interview_answer', 'deepseek-flash', 'error', 1, 'BACKUP_DRILL')`,
    [drillUser.id, randomUUID()],
  );
  await source.query(
    `INSERT INTO audit_logs (
       actor_user_id, actor_ref, actor_role, action, target_type, target_id
     )
     VALUES ($1, $2, 'support', 'backup.drill', 'user', $3)`,
    [drillUser.id, subject, drillUser.id],
  );

  const tablesResult = await source.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
  );
  const tables = tablesResult.rows.map((row) => row.table_name);
  const backup = {
    createdAt: new Date().toISOString(),
    sourceDatabase: sourceDb,
    tables: {},
    counts: {},
  };

  for (const table of tables) {
    if (table === "schema_migrations") continue;
    const byteaColumns = await source.query(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1 AND data_type = 'bytea'`,
      [table],
    );
    if (byteaColumns.rows.length > 0) {
      const hasRows = await source.query(`SELECT 1 FROM "${table}" LIMIT 1`);
      if (hasRows.rowCount && hasRows.rowCount > 0) {
        throw new Error(
          `表 ${table} 含 bytea 数据（如简历原文件）；本脚本是 JSON 逻辑演练，不能作为生产二进制备份方案，请改用 pg_dump/受管数据库备份。`,
        );
      }
    }
    const rows = await source.query(`SELECT * FROM "${table}"`);
    backup.tables[table] = rows.rows;
    backup.counts[table] = rows.rowCount ?? 0;
  }
  fs.writeFileSync(backupPath, JSON.stringify(backup), "utf8");

  await admin.query(`CREATE DATABASE "${tempDb}"`);
  tempCreated = true;
  const migrated = spawnSync(
    process.execPath,
    [path.join(root, "scripts", "db-migrate.mjs")],
    {
      cwd: root,
      env: { ...process.env, DATABASE_URL: tempUrl.toString() },
      stdio: "inherit",
      windowsHide: true,
    },
  );
  if (migrated.status !== 0) {
    throw new Error("恢复库迁移失败。");
  }

  tempClient = new pg.Client({ connectionString: tempUrl.toString() });
  await tempClient.connect();
  const restoreTables = Object.keys(backup.tables);
  await tempClient.query("BEGIN");
  await tempClient.query("SET LOCAL session_replication_role = 'replica'");
  if (restoreTables.length > 0) {
    await tempClient.query(
      `TRUNCATE TABLE ${restoreTables
        .map((table) => `"${table}"`)
        .join(", ")} CASCADE`,
    );
  }
  for (const table of restoreTables) {
    const rows = backup.tables[table];
    if (!rows || rows.length === 0) continue;
    await tempClient.query(
      `INSERT INTO "${table}"
       SELECT * FROM jsonb_populate_recordset(NULL::"${table}", $1::jsonb)`,
      [JSON.stringify(rows)],
    );
  }
  await tempClient.query("COMMIT");

  const verification = [];
  let allMatched = true;
  for (const table of restoreTables) {
    const countResult = await tempClient.query(
      `SELECT count(*)::int AS count FROM "${table}"`,
    );
    const expected = backup.counts[table];
    const actual = countResult.rows[0].count;
    const matched = expected === actual;
    if (!matched) allMatched = false;
    verification.push({ table, expected, actual, matched });
  }
  console.log(
    JSON.stringify(
      {
        backupFile: path.relative(root, backupPath),
        sourceDatabase: sourceDb,
        restoreDatabase: tempDb,
        tablesBackedUp: restoreTables.length,
        allCountsMatched: allMatched,
        mismatches: verification.filter((item) => !item.matched),
        sampleCounts: Object.fromEntries(
          ["users", "feedback_submissions", "audit_logs", "ai_credit_lots", "ai_credit_transactions", "ai_usage_events"].map(
            (table) => [table, backup.counts[table] ?? 0],
          ),
        ),
      },
      null,
      2,
    ),
  );
  if (!allMatched) throw new Error("恢复后的表计数不一致。");
  console.log("[backup-drill] 恢复演练通过：迁移后从备份还原，所有表计数一致。");
  } finally {
  await tempClient?.end().catch(() => undefined);
  if (tempCreated) {
    await admin
      .query(`DROP DATABASE IF EXISTS "${tempDb}" WITH (FORCE)`)
      .catch((error) => {
        console.error(
          "[backup-drill] 临时恢复库清理失败：",
          error instanceof Error ? error.message : "unknown error",
        );
        exitCode = 1;
      });
  }
  await cleanupSource().catch((error) => {
    console.error(
      "[backup-drill] 测试库临时样例清理失败：",
      error instanceof Error ? error.message : "unknown error",
    );
    exitCode = 1;
  });
  await source.end().catch(() => undefined);
  await admin.end().catch(() => undefined);
}
}

try {
  await main();
} catch (error) {
  console.error(
    "[backup-drill] 失败：",
    error instanceof Error ? error.message : "unknown error",
  );
  exitCode = 1;
}
process.exitCode = exitCode;
