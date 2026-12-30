import fs from "node:fs/promises";
import path from "node:path";

import pg from "pg";

const { Client } = pg;

function quote(client, name) {
  return client.escapeIdentifier(name);
}

async function listTables(client) {
  const result = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
  );
  return result.rows.map((row) => row.table_name);
}

export async function createBackup({ databaseUrl, outputPath }) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const tables = (await listTables(client)).filter((table) => table !== "schema_migrations");
    const backup = {
      format: "ai-recruit-json-v1",
      createdAt: new Date().toISOString(),
      source: "desktop",
      tables: {},
      counts: {},
    };
    for (const table of tables) {
      const data = await client.query(
        `SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb) AS rows
         FROM ${quote(client, table)} t`,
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
    return {
      outputPath,
      tables: Object.keys(backup.tables).length,
      rows: Object.values(backup.counts).reduce((sum, count) => sum + count, 0),
      counts: backup.counts,
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function readBackupFile(backupPath) {
  const backup = JSON.parse(await fs.readFile(backupPath, "utf8"));
  if (
    !backup ||
    backup.format !== "ai-recruit-json-v1" ||
    typeof backup.tables !== "object" ||
    Array.isArray(backup.tables)
  ) {
    throw new Error("备份文件格式不受支持，必须是 AI Recruit JSON 备份。");
  }
  for (const [table, rows] of Object.entries(backup.tables)) {
    if (!/^[a-z0-9_]+$/i.test(table) || !Array.isArray(rows)) {
      throw new Error(`备份文件包含无效表数据：${table}`);
    }
  }
  return backup;
}

export async function restoreBackupToDatabase({ databaseUrl, backup }) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const targetTables = await listTables(client);
    const targetSet = new Set(targetTables);
    const tables = Object.keys(backup.tables);
    for (const table of tables) {
      if (!targetSet.has(table)) {
        throw new Error(`备份包含当前版本不存在的表：${table}`);
      }
    }
    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL session_replication_role = 'replica'");
      // 新恢复库已由迁移写入内置方案/价格等种子数据。先清空备份涉及的表，
      // 再导入备份，避免与种子数据的主键冲突；CASCADE 只作用于同一临时库。
      if (tables.length > 0) {
        await client.query(
          `TRUNCATE TABLE ${tables.map((table) => quote(client, table)).join(", ")} CASCADE`,
        );
      }
      for (const table of tables) {
        const rows = backup.tables[table];
        if (!Array.isArray(rows) || rows.length === 0) continue;
        await client.query(
          `INSERT INTO ${quote(client, table)}
           SELECT * FROM jsonb_populate_recordset(NULL::${quote(client, table)}, $1::jsonb)`,
          [JSON.stringify(rows)],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
    const mismatches = [];
    for (const table of tables) {
      const result = await client.query(
        `SELECT count(*)::int AS count FROM ${quote(client, table)}`,
      );
      const actual = result.rows[0]?.count ?? 0;
      const expected = backup.counts?.[table] ?? backup.tables[table].length;
      if (actual !== expected) mismatches.push({ table, expected, actual });
    }
    if (mismatches.length > 0) {
      throw new Error(`恢复后行数不一致：${JSON.stringify(mismatches)}`);
    }
    return { tables: tables.length };
  } finally {
    await client.end().catch(() => undefined);
  }
}
