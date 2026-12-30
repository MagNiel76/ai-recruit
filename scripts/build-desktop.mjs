import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const distDir = ".next-desktop";
const desktopDist = path.join(root, distDir);
const runtimeDir = path.join(root, "desktop-runtime");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

async function exists(target) {
  return fs.access(target).then(() => true).catch(() => false);
}

async function removeEnvFiles(directory) {
  let removed = 0;
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) removed += await removeEnvFiles(full);
    else if (/^\.env(?:\.|$)/.test(entry.name)) {
      await fs.rm(full, { force: true });
      removed += 1;
    }
  }
  return removed;
}

const buildEnv = {
  ...process.env,
  AI_RECRUIT_DESKTOP_BUILD: "1",
  NEXT_DIST_DIR: distDir,
  NEXT_TELEMETRY_DISABLED: "1",
};
const tsconfigPath = path.join(root, "tsconfig.json");
const nextEnvPath = path.join(root, "next-env.d.ts");
const originalTsconfig = await fs.readFile(tsconfigPath, "utf8").catch(() => null);
const originalNextEnv = await fs.readFile(nextEnvPath, "utf8").catch(() => null);
let build;
try {
  build = spawnSync(process.execPath, [nextBin, "build"], {
    cwd: root,
    env: buildEnv,
    stdio: "inherit",
    windowsHide: true,
  });
} finally {
  // Next 构建会为 distDir 注入类型路径；桌面构建后恢复网页版配置。
  if (originalTsconfig !== null) await fs.writeFile(tsconfigPath, originalTsconfig, "utf8");
  if (originalNextEnv !== null) await fs.writeFile(nextEnvPath, originalNextEnv, "utf8");
}
if (build.status !== 0) {
  throw new Error(`Next 桌面构建失败（退出码 ${build.status}）。`);
}

const standaloneDir = path.join(desktopDist, "standalone");
const serverSource = path.join(standaloneDir, "server.js");
if (!(await exists(serverSource))) {
  throw new Error("未找到 Next standalone server.js，请检查 next.config.ts 的桌面构建条件。");
}

await fs.rm(runtimeDir, { recursive: true, force: true });
await fs.mkdir(runtimeDir, { recursive: true });
await fs.cp(standaloneDir, path.join(runtimeDir, "server"), {
  recursive: true,
  dereference: true,
});

const staticSource = path.join(desktopDist, "static");
if (await exists(staticSource)) {
  // Next standalone 不会自动复制静态资源；桌面运行时 cwd 是 server 目录。
  await fs.mkdir(path.join(runtimeDir, "server", distDir, "static"), { recursive: true });
  await fs.cp(staticSource, path.join(runtimeDir, "server", distDir, "static"), {
    recursive: true,
    dereference: true,
  });
  await fs.mkdir(path.join(runtimeDir, "server", ".next", "static"), { recursive: true });
  await fs.cp(staticSource, path.join(runtimeDir, "server", ".next", "static"), {
    recursive: true,
    dereference: true,
  });
}

const publicSource = path.join(root, "public");
if (await exists(publicSource)) {
  await fs.cp(publicSource, path.join(runtimeDir, "server", "public"), {
    recursive: true,
    dereference: true,
  });
}

await fs.cp(path.join(root, "db", "migrations"), path.join(runtimeDir, "migrations"), {
  recursive: true,
  dereference: true,
});

const removedEnvFiles = await removeEnvFiles(runtimeDir);
if (removedEnvFiles > 0) {
  console.warn(`[desktop-build] 已从桌面运行资源中移除 ${removedEnvFiles} 个 .env* 文件。`);
}

const serverSize = await fs
  .readdir(path.join(runtimeDir, "server"), { recursive: true, withFileTypes: true })
  .then((entries) =>
    Promise.all(
      entries
        .filter((entry) => entry.isFile())
        .map(async (entry) => {
          const full = path.join(entry.parentPath ?? entry.path ?? "", entry.name);
          return (await fs.stat(full)).size;
        }),
    ),
  )
  .then((sizes) => sizes.reduce((sum, size) => sum + size, 0))
  .catch(() => 0);

console.log(
  JSON.stringify(
    {
      runtimeDir,
      serverDir: path.join(runtimeDir, "server"),
      distDir,
      staticCopied: await exists(staticSource),
      migrationsCopied: true,
      removedEnvFiles,
      serverBytes: serverSize,
      note: "桌面运行资源已生成；请先使用 Electron 启动验证，再执行 electron-builder 打包。",
    },
    null,
    2,
  ),
);
