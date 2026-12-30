import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";

import {
  BrowserWindow,
  Menu,
  app,
  dialog,
  ipcMain,
  safeStorage,
  session,
  shell,
} from "electron";

import { createBackup, readBackupFile, restoreBackupToDatabase } from "./runtime/backup.mjs";
import {
  DESKTOP_DB_NAME,
  adminUrlFrom,
  buildDatabaseUrl,
  createDatabase,
  dropDatabase,
  findFreePort,
  getPendingMigrations,
  renameDatabase,
  runMigrations,
  safeDatabaseName,
  startLocalPostgres,
  stopLocalPostgres,
} from "./runtime/database.mjs";
import { startNextServer, stopChildProcess, waitForServerReady } from "./runtime/server.mjs";

const execFileAsync = promisify(execFile);
const APP_NAME = "AI Recruit";
const appDataRoot = (() => {
  const override = process.env.AI_RECRUIT_DESKTOP_DATA_DIR?.trim();
  if (override) return path.resolve(override);
  if (process.platform === "win32") {
    const base = process.env.LOCALAPPDATA || app.getPath("appData");
    return path.join(base, app.isPackaged ? APP_NAME : `${APP_NAME} Dev`);
  }
  return app.getPath("userData");
})();

fs.mkdirSync(appDataRoot, { recursive: true });
app.setName(APP_NAME);
app.setPath("userData", appDataRoot);

const runtimeRoot = app.isPackaged
  ? path.join(process.resourcesPath, "runtime")
  : path.join(app.getAppPath(), "desktop-runtime");
const paths = {
  dataRoot: appDataRoot,
  databaseDir: path.join(appDataRoot, "data", "postgres"),
  configDir: path.join(appDataRoot, "config"),
  configFile: path.join(appDataRoot, "config", "desktop.json"),
  apiKeyFile: path.join(appDataRoot, "config", "deepseek-api-key.bin"),
  logsDir: path.join(appDataRoot, "logs"),
  logFile: path.join(appDataRoot, "logs", "desktop.log"),
  backupsDir: path.join(appDataRoot, "backups"),
  runtimeDir: path.join(appDataRoot, "runtime"),
  serverDir: path.join(runtimeRoot, "server"),
  migrationsDir: path.join(runtimeRoot, "migrations"),
};

const state = {
  config: null,
  database: null,
  next: null,
  nextPort: null,
  baseUrl: null,
  accessToken: null,
  apiKey: null,
  window: null,
  splash: null,
  cleanupStarted: false,
  cleanupFinished: false,
  logStream: null,
  booted: false,
  acl: null,
};

function stamp() {
  return new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
}

function writeLog(level, event, fields = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  });
  if (state.logStream) state.logStream.write(`${line}\n`);
  if (!app.isPackaged) console.log(line);
}

function writeRawLog(prefix, text) {
  if (!state.logStream) return;
  for (const line of String(text).split(/\r?\n/)) {
    if (line.trim()) {
      state.logStream.write(
        `${JSON.stringify({ ts: new Date().toISOString(), level: "info", event: prefix, text: line.slice(0, 2000) })}\n`,
      );
    }
  }
}

async function exists(target) {
  return fsp.access(target).then(() => true).catch(() => false);
}

async function inspectAcl(target) {
  if (process.platform !== "win32") return { ok: true, skipped: true };
  try {
    const whoami = await execFileAsync("whoami", [], { windowsHide: true, timeout: 10_000 });
    const user = whoami.stdout.trim();
    const result = await execFileAsync("icacls", [target], {
      windowsHide: true,
      timeout: 30_000,
    });
    const aclText = result.stdout;
    const hasUser = aclText.toLowerCase().includes(user.toLowerCase());
    const hasBroadAccess = /Everyone:|BUILTIN\\Users|Authenticated Users/i.test(aclText);
    return { ok: hasUser && !hasBroadAccess, user, broadAccess: hasBroadAccess };
  } catch (error) {
    writeLog("warn", "desktop_acl_failed", {
      errorName: error instanceof Error ? error.name : "unknown error",
    });
    return { ok: false, error: error instanceof Error ? error.message : "unknown error" };
  }
}

async function ensureDirectories() {
  for (const directory of [
    paths.dataRoot,
    paths.configDir,
    paths.logsDir,
    paths.backupsDir,
    paths.runtimeDir,
  ]) {
    await fsp.mkdir(directory, { recursive: true });
  }
}

async function loadOrCreateConfig() {
  await fsp.mkdir(paths.configDir, { recursive: true });
  try {
    const parsed = JSON.parse(await fsp.readFile(paths.configFile, "utf8"));
    if (
      typeof parsed.dbPassword === "string" &&
      parsed.dbPassword.length >= 16 &&
      typeof parsed.mfaEncryptionKey === "string" &&
      parsed.mfaEncryptionKey.length >= 32
    ) {
      return parsed;
    }
    throw new Error("配置字段缺失");
  } catch (error) {
    if (await exists(paths.configFile)) {
      throw new Error(
        `本地配置损坏，无法读取：${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
  }
  const config = {
    dbPassword: randomBytes(24).toString("base64url"),
    mfaEncryptionKey: randomBytes(32).toString("base64url"),
    createdAt: new Date().toISOString(),
  };
  await fsp.writeFile(paths.configFile, JSON.stringify(config, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
  return config;
}

function apiKeyStorageAvailable() {
  try {
    return safeStorage.isEncryptionAvailable();
  } catch {
    return false;
  }
}

async function loadApiKey() {
  if (!apiKeyStorageAvailable() || !(await exists(paths.apiKeyFile))) return null;
  try {
    const encrypted = await fsp.readFile(paths.apiKeyFile);
    const key = safeStorage.decryptString(encrypted).trim();
    return key || null;
  } catch (error) {
    writeLog("warn", "desktop_api_key_decrypt_failed", {
      errorName: error instanceof Error ? error.name : "unknown error",
    });
    return null;
  }
}

async function saveApiKeyFile(key) {
  if (!apiKeyStorageAvailable()) {
    throw new Error("当前系统安全存储不可用，无法安全保存 API Key。");
  }
  const encrypted = safeStorage.encryptString(key);
  await fsp.writeFile(paths.apiKeyFile, encrypted, { mode: 0o600 });
}

async function getApiKeyStatus() {
  let updatedAt = null;
  if (await exists(paths.apiKeyFile)) {
    updatedAt = (await fsp.stat(paths.apiKeyFile)).mtime.toISOString();
  }
  return {
    configured: Boolean(state.apiKey),
    storageAvailable: apiKeyStorageAvailable(),
    updatedAt,
  };
}

async function buildNextEnv() {
  if (!state.config || !state.database || !state.baseUrl || !state.accessToken) {
    throw new Error("本地运行环境尚未初始化。");
  }
  return {
    APP_ORIGIN: state.baseUrl,
    DATABASE_URL: state.database.databaseUrl,
    TRUST_PROXY_HEADERS: "false",
    DESKTOP_MODE: "true",
    DESKTOP_ACCESS_TOKEN: state.accessToken,
    SESSION_COOKIE_SECURE: "false",
    BETA_INVITE_REQUIRED: "false",
    EMAIL_VERIFICATION_ENFORCED: "false",
    BILLING_MODE: "off",
    ADMIN_MFA_REQUIRED: "true",
    MFA_ENCRYPTION_KEY: state.config.mfaEncryptionKey,
    FEEDBACK_ENABLED: "true",
    DEEPSEEK_API_KEY: state.apiKey ?? "",
    AI_GLOBAL_DAILY_BUDGET_CNY:
      process.env.AI_GLOBAL_DAILY_BUDGET_CNY?.trim() || "50",
    AI_USER_DAILY_BUDGET_CNY:
      process.env.AI_USER_DAILY_BUDGET_CNY?.trim() || "5",
  };
}

async function startNext() {
  const envOverrides = await buildNextEnv();
  state.next = startNextServer({
    serverDir: paths.serverDir,
    port: state.nextPort,
    envOverrides,
    onStdout: (text) => writeRawLog("next_stdout", text),
    onStderr: (text) => writeRawLog("next_stderr", text),
  });
  await waitForServerReady({
    baseUrl: state.baseUrl,
    token: state.accessToken,
    child: state.next.child,
    timeoutMs: 90_000,
  });
  writeLog("info", "desktop_next_ready", { port: state.nextPort });
}

async function stopNext() {
  if (!state.next) return;
  const current = state.next;
  state.next = null;
  await stopChildProcess(current.child);
  writeLog("info", "desktop_next_stopped", { port: state.nextPort });
}

async function restartNext() {
  await stopNext();
  await startNext();
}

function registerSessionSecurity() {
  const browserSession = session.defaultSession;
  browserSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  browserSession.webRequest.onBeforeSendHeaders((details, callback) => {
    if (state.baseUrl && details.url.startsWith(state.baseUrl)) {
      details.requestHeaders["x-ai-recruit-desktop-token"] = state.accessToken;
    }
    callback({ requestHeaders: details.requestHeaders });
  });
}

function createSplash() {
  if (state.splash && !state.splash.isDestroyed()) return;
  state.splash = new BrowserWindow({
    width: 440,
    height: 260,
    frame: false,
    resizable: false,
    show: true,
    center: true,
    backgroundColor: "#06162e",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  const splashPath = path.join(app.getAppPath(), "desktop", "splash.html");
  void state.splash.loadFile(splashPath).catch(() => undefined);
}

function closeSplash() {
  if (state.splash && !state.splash.isDestroyed()) state.splash.close();
  state.splash = null;
}

function createWindow() {
  const preload = path.join(app.getAppPath(), "desktop", "preload.cjs");
  const icon = app.isPackaged
    ? path.join(process.resourcesPath, "icon.ico")
    : path.join(app.getAppPath(), "build", "icon.ico");
  const window = new BrowserWindow({
    width: 1440,
    height: 1000,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: "#f4f7fb",
    icon: fs.existsSync(icon) ? icon : undefined,
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });
  state.window = window;
  window.once("ready-to-show", () => {
    closeSplash();
    window.show();
  });
  window.on("closed", () => {
    if (state.window === window) state.window = null;
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (state.baseUrl && url.startsWith(state.baseUrl)) {
      void window.loadURL(url);
    } else if (/^https?:/i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (state.baseUrl && url.startsWith(state.baseUrl)) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) void shell.openExternal(url);
  });
  window.webContents.on("did-fail-load", (_event, code, description, url, isMainFrame) => {
    if (isMainFrame) {
      writeLog("error", "desktop_window_load_failed", {
        code,
        description,
        url: state.baseUrl,
      });
      dialog.showErrorBox(
        "AI Recruit 页面加载失败",
        `本地页面未能加载（${description || code}）。请查看日志目录后重试。`,
      );
    }
  });
  void window.loadURL(state.baseUrl).catch((error) => {
    writeLog("error", "desktop_load_url_failed", {
      errorName: error instanceof Error ? error.name : "unknown error",
    });
  });
  return window;
}

function showError(title, error) {
  const message = error instanceof Error ? error.message : String(error);
  writeLog("error", "desktop_startup_failed", { title, message });
  dialog.showErrorBox(title, message);
}

function buildMenu() {
  const template = [
    {
      label: APP_NAME,
      submenu: [
        {
          label: "账号与本地数据设置",
          click: () => {
            if (state.window) void state.window.loadURL(`${state.baseUrl}/account`);
          },
        },
        { type: "separator" },
        {
          label: "备份本地数据…",
          click: () => void backupFromMenu(),
        },
        {
          label: "从备份恢复数据…",
          click: () => void restoreFromMenu(),
        },
        { type: "separator" },
        {
          label: "检查更新",
          click: () => void checkForUpdatesInteractive(),
        },
        {
          label: "打开数据与日志目录",
          click: () => void shell.openPath(paths.dataRoot),
        },
        { type: "separator" },
        { label: "退出", role: "quit" },
      ],
    },
    {
      label: "编辑",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "视图",
      submenu: [
        { role: "reload" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function showSaveDialog(options) {
  return state.window
    ? dialog.showSaveDialog(state.window, options)
    : dialog.showSaveDialog(options);
}

function showOpenDialog(options) {
  return state.window
    ? dialog.showOpenDialog(state.window, options)
    : dialog.showOpenDialog(options);
}

function showMessageBox(options) {
  return state.window
    ? dialog.showMessageBox(state.window, options)
    : dialog.showMessageBox(options);
}

async function backupDataInteractive() {
  if (!state.database) throw new Error("本地数据库尚未就绪。");
  const result = await showSaveDialog({
    title: "备份 AI Recruit 本地数据",
    defaultPath: path.join(
      app.getPath("documents"),
      `ai-recruit-backup-${stamp()}.json`,
    ),
    filters: [{ name: "AI Recruit 数据备份", extensions: ["json"] }],
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  const outputPath = result.filePath.toLowerCase().endsWith(".json")
    ? result.filePath
    : `${result.filePath}.json`;
  const backup = await createBackup({
    databaseUrl: state.database.databaseUrl,
    outputPath,
  });
  writeLog("info", "desktop_backup_created", { tables: backup.tables, rows: backup.rows });
  return {
    ok: true,
    message: `备份完成：${backup.tables} 张表，${backup.rows} 行。备份文件包含个人数据，请妥善保管。`,
    path: outputPath,
  };
}

async function restoreDataInteractive() {
  if (!state.database) throw new Error("本地数据库尚未就绪。");
  const result = await showOpenDialog({
    title: "选择 AI Recruit 备份文件",
    properties: ["openFile"],
    filters: [{ name: "AI Recruit 数据备份", extensions: ["json"] }],
  });
  const filePath = result.filePaths[0];
  if (result.canceled || !filePath) return { ok: false, canceled: true };
  const backup = await readBackupFile(filePath);
  const confirm = await showMessageBox({
    type: "warning",
    buttons: ["取消", "确认恢复"],
    defaultId: 0,
    cancelId: 0,
    title: "确认恢复本地数据",
    message: "恢复备份会替换当前本地数据库。",
    detail:
      "系统会先自动创建当前数据的安全备份，再恢复所选文件；API Key 不包含在备份中，不会被替换。是否继续？",
  });
  if (confirm.response !== 1) return { ok: false, canceled: true };
  return performRestore(filePath, backup);
}

async function performRestore(filePath, preloadedBackup) {
  if (!state.database || !state.config) throw new Error("本地数据库尚未就绪。");
  const backup = preloadedBackup ?? (await readBackupFile(filePath));
  const time = stamp();
  const adminUrl = adminUrlFrom(state.database.databaseUrl);
  const tempDb = safeDatabaseName(`${DESKTOP_DB_NAME}_restore_${time}`);
  const oldDb = safeDatabaseName(`${DESKTOP_DB_NAME}_old_${time}`);
  const failedDb = safeDatabaseName(`${DESKTOP_DB_NAME}_failed_${time}`);
  const safetyPath = path.join(paths.backupsDir, `pre-restore-${time}.json`);
  let tempCreated = false;
  let switched = false;
  await fsp.mkdir(paths.backupsDir, { recursive: true });
  writeLog("info", "desktop_restore_started", { fileName: path.basename(filePath) });
  try {
    await createBackup({
      databaseUrl: state.database.databaseUrl,
      outputPath: safetyPath,
    });
    await stopNext();
    await createDatabase(adminUrl, tempDb);
    tempCreated = true;
    const tempUrl = buildDatabaseUrl({
      port: state.database.port,
      password: state.config.dbPassword,
      database: tempDb,
    });
    await runMigrations(tempUrl, paths.migrationsDir, (message) => writeLog("info", "restore_migration", { message }));
    await restoreBackupToDatabase({ databaseUrl: tempUrl, backup });
    await renameDatabase(adminUrl, DESKTOP_DB_NAME, oldDb);
    await renameDatabase(adminUrl, tempDb, DESKTOP_DB_NAME);
    tempCreated = false;
    switched = true;
    await startNext();
    await dropDatabase(adminUrl, oldDb).catch((error) => {
      writeLog("warn", "desktop_restore_old_db_drop_failed", {
        errorName: error instanceof Error ? error.name : "unknown error",
      });
    });
    writeLog("info", "desktop_restore_completed", { safetyBackup: safetyPath });
    return {
      ok: true,
      message: `恢复成功。恢复前的安全备份位于：${safetyPath}`,
      safetyBackup: safetyPath,
    };
  } catch (error) {
    writeLog("error", "desktop_restore_failed", {
      errorName: error instanceof Error ? error.name : "unknown error",
      message: error instanceof Error ? error.message : String(error),
    });
    if (switched) {
      try {
        await stopNext();
        await renameDatabase(adminUrl, DESKTOP_DB_NAME, failedDb);
        await renameDatabase(adminUrl, oldDb, DESKTOP_DB_NAME);
        await startNext();
        await dropDatabase(adminUrl, failedDb).catch(() => undefined);
      } catch (rollbackError) {
        writeLog("error", "desktop_restore_rollback_failed", {
          message: rollbackError instanceof Error ? rollbackError.message : String(rollbackError),
        });
      }
    }
    if (tempCreated) await dropDatabase(adminUrl, tempDb).catch(() => undefined);
    throw error;
  }
}

async function backupFromMenu() {
  try {
    const result = await backupDataInteractive();
    if (!result.canceled) {
      showMessageBox({
        type: "info",
        title: "备份完成",
        message: result.message ?? "备份完成。",
      });
    }
  } catch (error) {
    showError("备份失败", error);
  }
}

async function restoreFromMenu() {
  try {
    const result = await restoreDataInteractive();
    if (!result.canceled) {
      if (result.ok) {
        showMessageBox({
          type: "info",
          title: "恢复成功",
          message: result.message ?? "恢复成功，请重新加载页面。",
        });
      }
    }
  } catch (error) {
    showError("恢复失败", error);
  }
}

async function checkForUpdates() {
  if (!app.isPackaged) {
    return { ok: false, message: "开发模式不检查更新。" };
  }
  const feedUrl = process.env.AI_RECRUIT_UPDATE_URL?.trim();
  if (!feedUrl) {
    return {
      ok: false,
      message: "未配置更新源。请通过新的 AI-Recruit-Setup.exe 手动安装更新；管理员可设置 AI_RECRUIT_UPDATE_URL 后重新构建。",
    };
  }
  try {
    const updater = await import("electron-updater");
    const autoUpdater = updater.autoUpdater ?? updater.default?.autoUpdater;
    if (!autoUpdater) throw new Error("electron-updater 不可用");
    autoUpdater.setFeedURL({ provider: "generic", url: feedUrl });
    autoUpdater.autoDownload = false;
    const result = await autoUpdater.checkForUpdates();
    const version = result?.updateInfo?.version;
    return {
      ok: true,
      message: version
        ? `发现新版本 ${version}，可从更新源下载安装包。`
        : "当前已是最新版本。",
    };
  } catch (error) {
    return {
      ok: false,
      message: `检查更新失败：${error instanceof Error ? error.message : "unknown error"}`,
    };
  }
}

async function checkForUpdatesInteractive() {
  const result = await checkForUpdates();
  showMessageBox({
    type: result.ok ? "info" : "warning",
    title: "检查更新",
    message: result.message,
  });
}

function registerIpc() {
  ipcMain.handle("desktop:get-status", async () => ({
    version: app.getVersion(),
    dataRoot: paths.dataRoot,
    apiKey: await getApiKeyStatus(),
    acl: state.acl,
  }));
  ipcMain.handle("desktop:get-version", () => app.getVersion());
  ipcMain.handle("desktop:set-api-key", async (_event, key) => {
    const value = typeof key === "string" ? key.trim() : "";
    if (!/^[A-Za-z0-9._-]{8,512}$/.test(value)) {
      throw new Error("请输入有效的 DeepSeek API Key。");
    }
    if (!apiKeyStorageAvailable()) {
      throw new Error("当前系统安全存储不可用，无法保存 API Key。");
    }
    const previous = state.apiKey;
    const previousFile = await fsp.readFile(paths.apiKeyFile).catch(() => null);
    try {
      await saveApiKeyFile(value);
      state.apiKey = value;
      await restartNext();
      return { ok: true, apiKey: await getApiKeyStatus() };
    } catch (error) {
      state.apiKey = previous;
      if (previousFile) await fsp.writeFile(paths.apiKeyFile, previousFile, { mode: 0o600 }).catch(() => undefined);
      else await fsp.rm(paths.apiKeyFile, { force: true }).catch(() => undefined);
      await restartNext().catch(() => undefined);
      throw error;
    }
  });
  ipcMain.handle("desktop:clear-api-key", async () => {
    const previous = state.apiKey;
    const previousFile = await fsp.readFile(paths.apiKeyFile).catch(() => null);
    try {
      await fsp.rm(paths.apiKeyFile, { force: true });
      state.apiKey = null;
      await restartNext();
      return { ok: true, apiKey: await getApiKeyStatus() };
    } catch (error) {
      state.apiKey = previous;
      if (previousFile) await fsp.writeFile(paths.apiKeyFile, previousFile, { mode: 0o600 }).catch(() => undefined);
      await restartNext().catch(() => undefined);
      throw error;
    }
  });
  ipcMain.handle("desktop:backup-data", async () => {
    try {
      return await backupDataInteractive();
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "备份失败" };
    }
  });
  ipcMain.handle("desktop:restore-data", async () => {
    try {
      return await restoreDataInteractive();
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "恢复失败" };
    }
  });
  ipcMain.handle("desktop:check-updates", () => checkForUpdates());
}

async function boot() {
  await ensureDirectories();
  state.logStream = fs.createWriteStream(paths.logFile, { flags: "a" });
  writeLog("info", "desktop_boot_started", {
    packaged: app.isPackaged,
    dataRoot: paths.dataRoot,
    version: app.getVersion(),
  });
  state.acl = await inspectAcl(paths.dataRoot);
  state.config = await loadOrCreateConfig();
  createSplash();
  if (!(await exists(path.join(paths.serverDir, "server.js")))) {
    throw new Error(
      `桌面运行资源缺失：${paths.serverDir}。请先执行 pnpm desktop:prepare 构建运行资源。`,
    );
  }
  state.database = await startLocalPostgres({
    dataDir: paths.databaseDir,
    password: state.config.dbPassword,
    database: DESKTOP_DB_NAME,
    tempDir: path.join(paths.runtimeDir, "tmp"),
    onLog: (message) => {
      if (message.includes("ready to accept connections")) {
        writeLog("info", "desktop_postgres_ready", {});
      }
    },
    onError: (message) => {
      writeLog("error", "desktop_postgres_error", {
        message: message instanceof Error ? message.message : String(message).slice(0, 400),
      });
    },
  });
  writeLog("info", "desktop_postgres_started", { port: state.database.port });
  const pending = await getPendingMigrations(state.database.databaseUrl, paths.migrationsDir);
  if (pending.length > 0) {
    const backupPath = path.join(paths.backupsDir, `pre-migration-${stamp()}.json`);
    try {
      await createBackup({ databaseUrl: state.database.databaseUrl, outputPath: backupPath });
      writeLog("info", "desktop_pre_migration_backup", { pending: pending.length });
    } catch (error) {
      writeLog("warn", "desktop_pre_migration_backup_failed", {
        errorName: error instanceof Error ? error.name : "unknown error",
      });
    }
    await runMigrations(state.database.databaseUrl, paths.migrationsDir, (message) => {
      writeLog("info", "desktop_migration", { message });
    });
  }
  state.accessToken = randomBytes(32).toString("base64url");
  state.nextPort = await findFreePort();
  state.baseUrl = `http://127.0.0.1:${state.nextPort}`;
  state.apiKey = await loadApiKey();
  registerSessionSecurity();
  await startNext();
  createWindow();
  buildMenu();
  state.booted = true;
  writeLog("info", "desktop_booted", { port: state.nextPort });
}

async function cleanup() {
  if (state.cleanupStarted) return;
  state.cleanupStarted = true;
  writeLog("info", "desktop_cleanup_started", {});
  closeSplash();
  if (state.window && !state.window.isDestroyed()) {
    state.window.destroy();
    state.window = null;
  }
  await stopNext().catch((error) => {
    writeLog("error", "desktop_stop_next_failed", {
      message: error instanceof Error ? error.message : "unknown error",
    });
  });
  if (state.database?.embedded) {
    await stopLocalPostgres(state.database.embedded);
    state.database = null;
  }
  state.cleanupFinished = true;
  writeLog("info", "desktop_cleanup_finished", {});
  if (state.logStream) {
    await new Promise((resolve) => state.logStream.end(resolve));
    state.logStream = null;
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!state.window) return;
    if (state.window.isMinimized()) state.window.restore();
    state.window.show();
    state.window.focus();
  });
  app.whenReady().then(async () => {
    try {
      registerIpc();
      await boot();
    } catch (error) {
      showError("AI Recruit 启动失败", error);
      await cleanup().catch(() => undefined);
      state.cleanupFinished = true;
      app.quit();
    }
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && state.booted) createWindow();
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("before-quit", (event) => {
    if (state.cleanupFinished) return;
    event.preventDefault();
    if (state.cleanupStarted) return;
    void cleanup().finally(() => {
      state.cleanupFinished = true;
      app.quit();
    });
  });
}
