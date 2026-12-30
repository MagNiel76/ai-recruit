import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const args = process.argv.slice(2);
const envArgIndex = args.indexOf("--env-file");
const explicitEnvFile =
  envArgIndex >= 0 ? args[envArgIndex + 1] : undefined;

if (!process.env.DATABASE_URL) {
  const candidate = explicitEnvFile
    ? path.resolve(root, explicitEnvFile)
    : path.join(root, ".env.local");
  if (fs.existsSync(candidate)) {
    process.loadEnvFile(candidate);
  }
}

const errors = [];
const warnings = [];
const env = process.env;

function requireValue(name) {
  const value = env[name]?.trim();
  if (!value) errors.push(`缺少 ${name}`);
  return value ?? "";
}

function checkOrigin() {
  const origin = requireValue("APP_ORIGIN");
  if (!origin) return;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:") {
      errors.push("APP_ORIGIN 必须使用 https://");
    }
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(url.hostname)) {
      errors.push("APP_ORIGIN 不能使用本机地址作为正式生产域名");
    }
  } catch {
    errors.push("APP_ORIGIN 不是有效的 URL");
  }
}

function checkDatabase() {
  const url = requireValue("DATABASE_URL");
  if (!url) return;
  try {
    const parsed = new URL(url);
    if (
      /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(parsed.hostname) ||
      parsed.port === "55432"
    ) {
      errors.push("DATABASE_URL 看起来指向本机/embedded PostgreSQL，请改用受管数据库");
    }
    const sslMode = parsed.searchParams.get("sslmode");
    const sslEnabled = env.DATABASE_SSL?.trim().toLowerCase() === "true";
    if (!sslEnabled && !["require", "verify-ca", "verify-full"].includes(sslMode ?? "")) {
      errors.push("受管数据库必须启用 TLS：设置 DATABASE_SSL=true 或连接串 sslmode=require/verify-full");
    }
  } catch {
    errors.push("DATABASE_URL 不是有效的连接串");
  }
}

checkOrigin();
checkDatabase();
if (!env.DEEPSEEK_API_KEY?.trim()) errors.push("缺少 DEEPSEEK_API_KEY");

if (!env.SMTP_HOST?.trim()) errors.push("缺少 SMTP_HOST");
if (!env.MAIL_FROM?.trim()) errors.push("缺少 MAIL_FROM");
if (
  env.SMTP_HOST?.trim() &&
  (!env.SMTP_USER?.trim() || !env.SMTP_PASSWORD?.trim())
) {
  warnings.push("SMTP_USER / SMTP_PASSWORD 未设置：只有无需认证的内网中继可接受");
}
if (!env.LEGAL_OPERATOR_NAME?.trim()) errors.push("缺少 LEGAL_OPERATOR_NAME");
if (!env.LEGAL_CONTACT_EMAIL?.trim()) errors.push("缺少 LEGAL_CONTACT_EMAIL");

const mfaKey = env.MFA_ENCRYPTION_KEY?.trim() ?? "";
if (!mfaKey) {
  errors.push("缺少 MFA_ENCRYPTION_KEY（至少 32 字符随机密钥）");
} else if (mfaKey.length < 32 || /replace-with|change-me/i.test(mfaKey)) {
  errors.push("MFA_ENCRYPTION_KEY 必须是至少 32 字符的随机密钥，不能使用模板占位符");
}
if (env.ADMIN_MFA_REQUIRED?.trim().toLowerCase() !== "true") {
  errors.push("ADMIN_MFA_REQUIRED 必须为 true，管理员敏感操作必须强制 MFA");
}

if (env.TRUST_PROXY_HEADERS?.trim().toLowerCase() !== "true") {
  errors.push(
    "TRUST_PROXY_HEADERS 必须显式设为 true；同时必须由可信反向代理覆盖转发头",
  );
}
if (env.EMAIL_VERIFICATION_ENFORCED?.trim().toLowerCase() === "false") {
  errors.push("EMAIL_VERIFICATION_ENFORCED 不能为 false；公开生产必须验证邮箱");
}
if (env.BETA_INVITE_REQUIRED?.trim().toLowerCase() === "false") {
  errors.push("BETA_INVITE_REQUIRED 不能为 false；公网内测必须保持邀请制");
}
if (env.BILLING_MODE?.trim() !== "enforce" && env.BILLING_MODE?.trim() !== "shadow") {
  warnings.push("BILLING_MODE 未设为 enforce/shadow；请确认商业化扣费策略");
}
if (!env.AI_GLOBAL_DAILY_BUDGET_CNY?.trim()) {
  warnings.push("未设置 AI_GLOBAL_DAILY_BUDGET_CNY，将使用默认每日成本保护");
}
if (!env.AI_USER_DAILY_BUDGET_CNY?.trim()) {
  warnings.push("未设置 AI_USER_DAILY_BUDGET_CNY，将使用默认每账号成本保护");
}
if (!env.AI_ALERT_WEBHOOK_URL?.trim()) {
  warnings.push("未设置 AI_ALERT_WEBHOOK_URL，AI 成本/失败率告警只能由外部日志监控捕获");
}

console.log("[production-check] 仅报告变量是否配置，不输出任何密钥值");
if (warnings.length > 0) {
  console.log("\n警告：");
  for (const item of warnings) console.log(`- ${item}`);
}
if (errors.length > 0) {
  console.log("\n阻塞项：");
  for (const item of errors) console.log(`- ${item}`);
  console.log(`\n结果：未通过（${errors.length} 个阻塞项，${warnings.length} 个警告）`);
  process.exitCode = 1;
} else {
  console.log(`\n结果：配置检查通过（${warnings.length} 个警告）`);
}
