import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { startSmtpCapture } from "./test-smtp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const suite = process.argv[2] ?? "api";
const suiteDirs = {
  api: "api",
  e2e: "e2e",
  "live-ai": "live-ai",
};
if (!(suite in suiteDirs)) {
  throw new Error(
    "用法：node scripts/test-with-server.mjs <api|e2e|live-ai>",
  );
}

try {
  process.loadEnvFile(path.join(root, ".env.local"));
} catch {
  // 环境变量也可以完全由进程环境提供。
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
if (!testDatabaseUrl) {
  throw new Error("缺少 TEST_DATABASE_URL，拒绝在业务数据库上运行自动化测试。");
}

const prepare = spawnSync(
  process.execPath,
  [path.join(root, "scripts", "test-db.mjs")],
  {
    cwd: root,
    env: { ...process.env, TEST_DATABASE_URL: testDatabaseUrl },
    stdio: "inherit",
    windowsHide: true,
  },
);
if (prepare.status !== 0) {
  throw new Error("测试数据库准备失败。");
}

const runId = `qa-${new Date()
  .toISOString()
  .replace(/[-:.TZ]/g, "")
  .slice(0, 14)}-${randomBytes(3).toString("hex")}`;
const port = Number(process.env.TEST_PORT ?? "3100");
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const resultsDir = path.join(root, "test-results");
await fsp.mkdir(resultsDir, { recursive: true });
const serverLogPath = path.join(resultsDir, `server-${runId}.log`);
const serverLog = fs.createWriteStream(serverLogPath, { flags: "w" });
const mailSpoolPath = path.join(resultsDir, `mail-${runId}.jsonl`);
const smtp = await startSmtpCapture({ spoolPath: mailSpoolPath });
const nextEnvPath = path.join(root, "next-env.d.ts");
const tsconfigPath = path.join(root, "tsconfig.json");
const originalNextEnv = await fsp.readFile(nextEnvPath, "utf8").catch(() => null);
const originalTsconfig = await fsp
  .readFile(tsconfigPath, "utf8")
  .catch(() => null);

const serverEnv = {
  ...process.env,
  DATABASE_URL: testDatabaseUrl,
  TEST_DATABASE_URL: testDatabaseUrl,
  NEXT_DIST_DIR: ".next-test",
  NEXT_TELEMETRY_DISABLED: "1",
  NODE_NO_WARNINGS: "1",
  APP_ORIGIN: baseUrl,
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(smtp.port),
  SMTP_SECURE: "false",
  SMTP_REQUIRE_TLS: "false",
  MAIL_FROM: "AI Recruit Test <no-reply@qa.invalid>",
  TEST_MAIL_SPOOL: mailSpoolPath,
  DEEPSEEK_API_KEY:
    suite === "live-ai" ? process.env.DEEPSEEK_API_KEY?.trim() ?? "" : "",
};

const server = spawn(
  process.execPath,
  [nextBin, "dev", "--hostname", "127.0.0.1", "--port", String(port)],
  {
    cwd: root,
    env: serverEnv,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  },
);
server.stdout.pipe(serverLog);
server.stderr.pipe(serverLog);

function stopServer() {
  if (server.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    server.kill("SIGTERM");
  }
}

let exitCode = 1;
try {
  let ready = false;
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) break;
    try {
      const response = await fetch(`${baseUrl}/login`);
      if (response.status === 200) {
        ready = true;
        break;
      }
    } catch {
      // 服务尚未监听。
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) {
    throw new Error(
      `测试服务未就绪。请查看 ${path.relative(root, serverLogPath)}。`,
    );
  }

  const testDir = path.join(root, "tests", suiteDirs[suite]);
  const files = [];
  async function walk(directory) {
    const entries = await fsp.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && entry.name.endsWith(".test.ts")) files.push(full);
    }
  }
  await walk(testDir).catch(() => undefined);
  files.sort();
  const requestedFiles = process.env.TEST_FILES?.trim()
    ? process.env.TEST_FILES.split(",").map((item) => item.trim()).filter(Boolean)
    : [];
  const selectedFiles = requestedFiles.length > 0
    ? files.filter((file) => requestedFiles.some((part) => file.includes(part)))
    : files;
  if (selectedFiles.length === 0) {
    throw new Error(`未找到测试文件：tests/${suiteDirs[suite]}`);
  }

  const runner = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--test",
      "--test-concurrency=1",
      ...selectedFiles,
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        TEST_BASE_URL: baseUrl,
        TEST_DATABASE_URL: testDatabaseUrl,
        TEST_RUN_ID: runId,
        TEST_MAIL_SPOOL: mailSpoolPath,
        DEEPSEEK_API_KEY:
          suite === "live-ai" ? process.env.DEEPSEEK_API_KEY?.trim() ?? "" : "",
      },
      stdio: "inherit",
      windowsHide: true,
    },
  );
  exitCode = await new Promise((resolve) => {
    runner.once("exit", (code, signal) => {
      resolve(code ?? (signal ? 1 : 0));
    });
  });
} catch (error) {
  console.error(
    error instanceof Error ? error.message : String(error),
  );
  exitCode = 1;
} finally {
  stopServer();
  await new Promise((resolve) => setTimeout(resolve, 500));
  await smtp.close().catch(() => undefined);
  if (originalNextEnv !== null) {
    await fsp.writeFile(nextEnvPath, originalNextEnv, "utf8").catch(() => undefined);
  }
  if (originalTsconfig !== null) {
    await fsp.writeFile(tsconfigPath, originalTsconfig, "utf8").catch(() => undefined);
  }
  serverLog.end();
  console.log(`[test] 运行标识：${runId}`);
  console.log(`[test] 测试服务日志：${path.relative(root, serverLogPath)}`);
}

process.exitCode = exitCode;
