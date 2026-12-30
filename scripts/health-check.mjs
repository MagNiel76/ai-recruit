import process from "node:process";

const base =
  process.env.HEALTHCHECK_URL?.trim() ||
  `${(process.env.APP_ORIGIN?.trim() || "http://127.0.0.1:3000").replace(/\/$/, "")}/api/health`;
const timeoutMs = Number(process.env.HEALTHCHECK_TIMEOUT_MS || 10_000);
let ok = false;
let status = 0;
let database = null;
try {
  const response = await fetch(base, {
    signal: AbortSignal.timeout(Number.isFinite(timeoutMs) ? timeoutMs : 10_000),
    headers: { Accept: "application/json" },
  });
  status = response.status;
  const payload = await response.json().catch(() => null);
  database = payload?.database ?? payload?.data?.database ?? null;
  ok = response.status === 200 && database === "ok";
} catch (error) {
  console.error(
    `[health-check] failed: ${error instanceof Error ? error.name : "unknown error"}`,
  );
}
const summary = {
  checkedAt: new Date().toISOString(),
  url: base,
  status,
  database,
  ok,
};
console.log(JSON.stringify(summary));
if (!ok) {
  process.exitCode = 1;
  const webhook = process.env.AI_ALERT_WEBHOOK_URL?.trim();
  if (webhook) {
    await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "ai_recruit_health_check_failed",
        ...summary,
      }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined);
  }
}
