import path from "node:path";
import process from "node:process";

import nodemailer from "nodemailer";

const root = process.cwd();
if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile(path.join(root, ".env.local"));
  } catch {
    // SMTP 验证不依赖数据库；缺少 .env.local 时仍可读取进程环境变量。
  }
}

const args = process.argv.slice(2);
const toIndex = args.indexOf("--to");
const to = toIndex >= 0 ? args[toIndex + 1]?.trim() : "";
if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
  console.error("用法：node scripts/verify-smtp.mjs --to <收件邮箱> --confirm");
  process.exit(1);
}
if (!args.includes("--confirm")) {
  console.error("请添加 --confirm，确认你真的要向该邮箱发送一封 SMTP 验证邮件。");
  process.exit(1);
}

const host = process.env.SMTP_HOST?.trim();
const port = Number(process.env.SMTP_PORT?.trim() || "587");
const secure = process.env.SMTP_SECURE?.trim().toLowerCase() === "true";
const requireTls = process.env.SMTP_REQUIRE_TLS?.trim().toLowerCase() === "true";
const user = process.env.SMTP_USER?.trim();
const pass = process.env.SMTP_PASSWORD?.trim();
const from = process.env.MAIL_FROM?.trim();
const appOrigin = process.env.APP_ORIGIN?.trim();

if (!host || !from) {
  console.error("SMTP_HOST 或 MAIL_FROM 未配置。");
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host,
  port: Number.isFinite(port) ? port : 587,
  secure,
  requireTLS: requireTls,
  auth: user && pass ? { user, pass } : undefined,
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
});

try {
  await transporter.verify();
  const info = await transporter.sendMail({
    from,
    to,
    subject: "AI Recruit SMTP 配置验证",
    text: [
      "这是一封由 AI Recruit 运维脚本发送的 SMTP 配置验证邮件。",
      appOrigin ? `应用地址：${appOrigin}` : "APP_ORIGIN 尚未配置。",
      `发送时间：${new Date().toISOString()}`,
      "如果你没有预期收到这封邮件，请检查发件配置或通知运维人员。",
    ].join("\n"),
  });
  console.log(
    `[smtp-verify] 发送成功：${info.accepted?.length ?? 0} 个收件人，messageId=${info.messageId ?? "n/a"}`,
  );
} catch (error) {
  const code = error && typeof error === "object" && "code" in error ? error.code : "unknown";
  console.error(`[smtp-verify] 失败：${code}`);
  process.exitCode = 1;
} finally {
  transporter.close();
}
