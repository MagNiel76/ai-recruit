if (typeof window !== "undefined") {
  throw new Error(
    "邮件发送模块不能在浏览器中运行。",
  );
}

import nodemailer from "nodemailer";

export class EmailServiceError extends Error {
  readonly code: "NOT_CONFIGURED" | "SEND_FAILED";

  constructor(
    code: "NOT_CONFIGURED" | "SEND_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "EmailServiceError";
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

type EmailConfig = {
  host: string;
  port: number;
  secure: boolean;
  requireTls: boolean;
  user: string | null;
  password: string | null;
  from: string;
};

function readEmailConfig(): EmailConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.MAIL_FROM?.trim();
  const user = process.env.SMTP_USER?.trim() || null;
  const password = process.env.SMTP_PASSWORD?.trim() || null;
  if (!host || !from) return null;
  if ((user && !password) || (!user && password)) return null;

  const rawPort = Number(process.env.SMTP_PORT ?? "587");
  const port =
    Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65_535
      ? rawPort
      : 587;
  const rawSecure = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    rawSecure === "true" ? true : rawSecure === "false" ? false : port === 465;
  return {
    host,
    port,
    secure,
    requireTls:
      process.env.SMTP_REQUIRE_TLS?.trim().toLowerCase() === "true",
    user,
    password,
    from,
  };
}

export function isEmailDeliveryConfigured() {
  return readEmailConfig() !== null;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function getEmailOrigin(request: Request) {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.origin;
      }
    } catch {
      // Fall through to the explicit configuration error below.
    }
    throw new EmailServiceError(
      "NOT_CONFIGURED",
      "APP_ORIGIN 配置无效，无法生成验证链接。",
    );
  }
  if (process.env.NODE_ENV === "production") {
    throw new EmailServiceError(
      "NOT_CONFIGURED",
      "生产环境必须配置 APP_ORIGIN 后才能发送邮件。",
    );
  }
  return new URL(request.url).origin;
}

async function sendEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const config = readEmailConfig();
  if (!config) {
    throw new EmailServiceError(
      "NOT_CONFIGURED",
      "邮件服务尚未配置，请联系管理员配置 SMTP。",
    );
  }
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.requireTls,
    auth:
      config.user && config.password
        ? { user: config.user, pass: config.password }
        : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  try {
    return await transport.sendMail({
      from: config.from,
      to,
      subject,
      text,
      html,
    });
  } catch {
    throw new EmailServiceError(
      "SEND_FAILED",
      "验证邮件暂时无法发送，请稍后重新发送。",
    );
  } finally {
    transport.close();
  }
}

export async function sendVerificationEmail({
  to,
  token,
  origin,
}: {
  to: string;
  token: string;
  origin: string;
}) {
  const link = `${origin}/verify-email?token=${encodeURIComponent(token)}`;
  const subject = "请验证你的 AI Recruit 邮箱";
  const text = [
    "你好，",
    "",
    "你正在注册或验证 AI Recruit 账号。请打开以下链接，并在页面上点击“确认验证邮箱”：",
    "",
    link,
    "",
    "该链接 24 小时内有效，只能使用一次。如果不是你本人操作，请忽略这封邮件。",
  ].join("\n");
  const html = `
    <div style="font-family:system-ui,sans-serif;line-height:1.7;color:#172033">
      <h2>验证你的 AI Recruit 邮箱</h2>
      <p>请点击下面的链接，并在页面上确认验证。链接 24 小时内有效，只能使用一次。</p>
      <p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
      <p>如果不是你本人操作，请忽略这封邮件。</p>
    </div>
  `;
  await sendEmail({ to, subject, text, html });
}

export async function sendPasswordResetEmail({
  to,
  token,
  origin,
}: {
  to: string;
  token: string;
  origin: string;
}) {
  const link = `${origin}/reset-password?token=${encodeURIComponent(token)}`;
  const subject = "重置你的 AI Recruit 密码";
  const text = [
    "你好，",
    "",
    "我们收到重置 AI Recruit 密码的请求。请打开以下链接设置新密码：",
    "",
    link,
    "",
    "该链接 30 分钟内有效，只能使用一次。重置成功后，所有设备上的登录会话都会失效。",
    "如果不是你本人操作，请忽略这封邮件，原密码不会被改变。",
  ].join("\n");
  const html = `
    <div style="font-family:system-ui,sans-serif;line-height:1.7;color:#172033">
      <h2>重置你的 AI Recruit 密码</h2>
      <p>请点击下面的链接设置新密码。链接 30 分钟内有效，只能使用一次；重置后所有设备都需要重新登录。</p>
      <p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
      <p>如果不是你本人操作，请忽略这封邮件，原密码不会被改变。</p>
    </div>
  `;
  await sendEmail({ to, subject, text, html });
}
