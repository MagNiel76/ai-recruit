import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
} catch {
  // 生产环境可直接注入变量。
}

const secrets = new Map();
function addSecret(label, value) {
  const text = value?.trim();
  if (text && text.length >= 12) secrets.set(label, text);
}
addSecret("DEEPSEEK_API_KEY", process.env.DEEPSEEK_API_KEY);
addSecret("SMTP_PASSWORD", process.env.SMTP_PASSWORD);
addSecret("MFA_ENCRYPTION_KEY", process.env.MFA_ENCRYPTION_KEY);
try {
  const dbUrl = new URL(process.env.DATABASE_URL);
  addSecret("DATABASE_PASSWORD", decodeURIComponent(dbUrl.password));
} catch {
  // 连接串不存在或格式不规则时跳过密码扫描。
}

const destinations = [".next/static", ".next/server"];
if (process.argv.includes("--include-logs")) destinations.push("test-results");
const files = [];
async function walk(target) {
  let entries;
  try {
    entries = await fs.readdir(target, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.isFile() && /\.(js|mjs|json|html|css|log|txt|map)$/i.test(entry.name)) {
      files.push(full);
    }
  }
}
for (const destination of destinations) await walk(destination);

const findings = [];
let scanned = 0;
for (const file of files) {
  const stat = await fs.stat(file).catch(() => null);
  if (!stat || stat.size > 20 * 1024 * 1024) continue;
  const content = await fs.readFile(file, "utf8").catch(() => "");
  scanned += 1;
  for (const [label, value] of secrets) {
    if (content.includes(value)) findings.push({ label, file });
  }
}
const summary = {
  checkedAt: new Date().toISOString(),
  secretVariablesChecked: [...secrets.keys()],
  destinations,
  filesScanned: scanned,
  findings,
  passed: findings.length === 0,
};
console.log(JSON.stringify(summary, null, 2));
if (findings.length > 0) process.exitCode = 1;
