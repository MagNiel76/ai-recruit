import fs from "node:fs/promises";

const SPOOL_PATH = process.env.TEST_MAIL_SPOOL?.trim();

type CapturedMail = {
  receivedAt: string;
  from: string;
  to: string[];
  raw: string;
};

function decodeQuotedPrintable(value: string) {
  return value
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9a-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
}

async function readMessages(): Promise<CapturedMail[]> {
  if (!SPOOL_PATH) return [];
  const text = await fs.readFile(SPOOL_PATH, "utf8").catch(() => "");
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as CapturedMail];
      } catch {
        return [];
      }
    });
}

export async function waitForMailLink({
  to,
  kind,
  timeoutMs = 15_000,
}: {
  to: string;
  kind: "verify-email" | "reset-password";
  timeoutMs?: number;
}) {
  const deadline = Date.now() + timeoutMs;
  const linkPattern = new RegExp(
    `https?://[^\\s"'<>]+/${kind}\\?token=[A-Za-z0-9_%=-]+`,
    "i",
  );
  while (Date.now() < deadline) {
    const messages = await readMessages();
    for (const message of messages.reverse()) {
      if (!message.to.some((recipient) => recipient.includes(to))) continue;
      const decoded = decodeQuotedPrintable(message.raw);
      const link = decoded.match(linkPattern)?.[0]?.replaceAll("&amp;", "&");
      if (!link) continue;
      const token = new URL(link).searchParams.get("token");
      if (token) return { link, token, message };
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(
    `没有在测试邮件中收到 ${to} 的 ${kind} 链接（${SPOOL_PATH ?? "未配置 TEST_MAIL_SPOOL"}）。`,
  );
}
