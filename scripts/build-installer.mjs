import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempDir = path.join(root, ".desktop-build-tmp");
await fs.mkdir(tempDir, { recursive: true });

const env = {
  ...process.env,
  // 当前受限 Windows 会话的系统 TEMP 对 NSIS 子进程不可写；使用项目内独立可写目录。
  TEMP: tempDir,
  TMP: tempDir,
  CSC_IDENTITY_AUTO_DISCOVERY: process.env.CSC_IDENTITY_AUTO_DISCOVERY ?? "false",
  ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES:
    process.env.ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES ?? "true",
};

const electronBuilderCli = path.join(root, "node_modules", "electron-builder", "cli.js");
const envFix = path.join(root, "scripts", "electron-builder-env-fix.cjs");

const child = spawn(
  process.execPath,
  ["--require", envFix, electronBuilderCli, "--win", "nsis", "--x64"],
  {
    cwd: root,
    env,
    stdio: "inherit",
    windowsHide: false,
  },
);

const exitCode = await new Promise((resolve, reject) => {
  child.once("error", reject);
  child.once("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
});

if (exitCode !== 0) {
  console.error(
    `[desktop-build] NSIS 安装包构建失败（退出码 ${exitCode}）。临时目录：${tempDir}`,
  );
}
process.exit(exitCode);
