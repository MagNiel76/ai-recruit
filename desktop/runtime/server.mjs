import { spawn, spawnSync } from "node:child_process";
import path from "node:path";

import { findFreePort } from "./database.mjs";

export { findFreePort };

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function startNextServer({
  serverDir,
  port,
  envOverrides,
  onStdout,
  onStderr,
}) {
  const serverPath = path.join(serverDir, "server.js");
  const customNode = process.env.AI_RECRUIT_NODE_BINARY?.trim();
  const nodeExecutable = customNode || process.execPath;
  const env = {
    ...process.env,
    ...envOverrides,
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  if (customNode) {
    delete env.ELECTRON_RUN_AS_NODE;
  } else if (process.versions.electron) {
    env.ELECTRON_RUN_AS_NODE = "1";
  }
  // 桌面模式只能连接本地回环数据库，不能继承开发/生产外部数据库开关。
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  delete env.MIGRATION_DATABASE_URL;
  delete env.TEST_DATABASE_URL;
  const child = spawn(nodeExecutable, [serverPath], {
    cwd: serverDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdout?.on("data", (chunk) => {
    const text = chunk.toString();
    onStdout?.(text);
  });
  child.stderr?.on("data", (chunk) => {
    const text = chunk.toString();
    onStderr?.(text);
  });
  child.on("error", (error) => {
    onStderr?.(`[desktop] Next 子进程错误：${error.message}\n`);
  });
  return { child, serverPath, nodeExecutable };
}

export async function waitForServerReady({
  baseUrl,
  token,
  timeoutMs = 90_000,
  child,
}) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(`本地服务提前退出（退出码 ${child.exitCode}）。`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        headers: token ? { "x-ai-recruit-desktop-token": token } : {},
        signal: AbortSignal.timeout(3_000),
      });
      const payload = await response.json().catch(() => null);
      const database = payload?.database ?? payload?.data?.database ?? null;
      if (response.status === 200 && database === "ok") return;
      lastError = new Error(`健康检查返回 ${response.status}/${database ?? "unknown"}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(350);
  }
  throw new Error(
    `本地服务未在 ${Math.round(timeoutMs / 1000)} 秒内就绪：${lastError instanceof Error ? lastError.message : "unknown"}`,
  );
}

export async function stopChildProcess(child, timeoutMs = 5_000) {
  if (!child || child.exitCode !== null) return;
  try {
    child.kill();
  } catch {
    // 继续走强制清理。
  }
  const exited = await Promise.race([
    new Promise((resolve) => {
      child.once("exit", () => resolve(true));
    }),
    sleep(timeoutMs).then(() => false),
  ]);
  if (exited || child.exitCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    try {
      child.kill("SIGKILL");
    } catch {
      // 已退出。
    }
  }
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    sleep(2_000),
  ]);
}
