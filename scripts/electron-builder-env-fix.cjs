// electron-builder 26.18.0 在 Windows 上调用 NSIS 中间安装器时只传入
// { __COMPAT_LAYER: "RunAsInvoker" }，没有合并 SystemRoot/TEMP/PATH 等系统变量。
// 在本项目受限的 Windows 会话中，系统默认 TEMP 对 NSIS 子进程不可写，会导致中间
// 安装器以退出码 2 结束。构建脚本会把 TEMP/TMP 指向项目内可写目录；这里再把
// 完整环境变量合并给子进程，并清理上次失败留下的中间卸载器。
// 该补丁只在构建进程中加载，不影响最终安装包或应用运行时安全设置。
const childProcess = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

if (!childProcess.__aiRecruitEnvFixApplied) {
  childProcess.__aiRecruitEnvFixApplied = true;

  const originalExecFile = childProcess.execFile;

  function isIntermediateInstaller(file, args) {
    return (
      path.basename(String(file)).toLowerCase() === "ai-recruit-setup.exe" &&
      Array.isArray(args) &&
      args.length === 0
    );
  }

  function removeStaleUninstaller(installerPath) {
    // 与 app-builder-lib 的命名保持一致：basename(installer, "exe") + "__uninstaller.exe"。
    const uninstallerPath = path.join(
      path.dirname(installerPath),
      `${path.basename(installerPath, "exe")}__uninstaller.exe`,
    );
    try {
      fs.rmSync(uninstallerPath, { force: true });
    } catch {
      // 后续由 NSIS 报告真实错误。
    }
  }

  childProcess.execFile = function execFileWithMergedEnv(file, args, options, callback) {
    if (typeof options === "function") {
      callback = options;
      options = undefined;
    }
    if (options?.env && !options.env.SystemRoot) {
      options = { ...options, env: { ...process.env, ...options.env } };
    }
    if (isIntermediateInstaller(file, args)) {
      removeStaleUninstaller(String(file));
    }
    return originalExecFile.call(childProcess, file, args, options, callback);
  };
}
