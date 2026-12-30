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

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("DATABASE_URL 未配置。");
}

const args = process.argv.slice(2);
const revoke = args.includes("--revoke");
const positional = args.filter((arg) => arg !== "--revoke" && arg !== "--");
const email = positional[0]?.trim().toLowerCase();
const role = positional[1]?.trim().toLowerCase() || "admin";

if (!email) {
  console.error(
    "用法：node scripts/admin-grant.mjs <email> [owner|admin|support] [--revoke]",
  );
  process.exit(1);
}
if (!["owner", "admin", "support"].includes(role)) {
  console.error("角色只能是 owner、admin 或 support。");
  process.exit(1);
}

const pool = new Pool({
  connectionString: databaseUrl,
  max: 1,
  connectionTimeoutMillis: 5_000,
});

try {
  const found = await pool.query(
    "SELECT id, email FROM users WHERE lower(email) = lower($1) LIMIT 1",
    [email],
  );
  const user = found.rows[0];
  if (!user) {
    throw new Error("未找到该邮箱对应的已注册账号。");
  }

  if (revoke) {
    await pool.query(
      `UPDATE admin_memberships
       SET status = 'suspended', updated_at = now()
       WHERE user_id = $1`,
      [user.id],
    );
    await pool.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES (NULL, NULL, 'bootstrap', 'admin.revoke', 'user', $1, $2::jsonb)`,
      [user.id, JSON.stringify({ role })],
    );
    console.log(`[admin] 已停用运营权限：${user.email}`);
  } else {
    await pool.query(
      `INSERT INTO admin_memberships (user_id, role, status)
       VALUES ($1, $2, 'active')
       ON CONFLICT (user_id) DO UPDATE
       SET role = EXCLUDED.role, status = 'active', updated_at = now()`,
      [user.id, role],
    );
    await pool.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES (NULL, NULL, 'bootstrap', 'admin.grant', 'user', $1, $2::jsonb)`,
      [user.id, JSON.stringify({ role })],
    );
    console.log(`[admin] 已授予 ${role} 运营权限：${user.email}`);
  }
} catch (error) {
  console.error(
    `[admin] 失败：${error instanceof Error ? error.message : "unknown error"}`,
  );
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => undefined);
}
