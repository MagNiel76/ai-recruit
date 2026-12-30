# AI Recruit Windows 桌面化迁移评估与实施计划

> 文档阶段：**第一步：技术方案评估**
>
> 评估日期：2026-12-30
>
> 当前状态：**仅完成评估与计划，尚未实施桌面封装，未修改业务代码，未生成安装包，未调用真实 AI。**

## 1. 结论摘要

推荐方案：**Electron + Next.js standalone 本地服务 + embedded PostgreSQL + electron-builder（NSIS）**。

目标交付物：

- `AI-Recruit-Setup.exe`
- 安装/使用说明
- 本地数据备份、恢复与迁移说明
- DeepSeek API Key 配置说明
- 卸载说明
- 完整测试报告

推荐理由：

1. 现有项目是 **Next.js 16.5.3 App Router + Node.js 服务端**，不是静态站点；58 个 API 路由全部声明 `runtime = "nodejs"`，28 个页面依赖服务端渲染、Cookie 会话、数据库权限和文件解析。
2. 核心业务全部建立在 **PostgreSQL** 上，包括 JSONB、事务、行锁、不可变流水、审计、触发器、积分 FIFO 和并发预占。改为 SQLite 会重写业务层，违反“复用现有代码、保留核心规则”的约束。
3. Electron 主进程本身是 Node 运行时，可以直接管理 Node 子进程、`embedded-postgres`、本地端口、数据目录、文件对话框和安装生命周期；不需要引入 Rust 侧车与第二套构建链。
4. Tauri 的壳更小，但 Tauri 不能直接运行 Next.js 服务端代码，必须额外打包 Node sidecar；而当前本地数据库又依赖 Node 包 `embedded-postgres`，在 Tauri 下仍需 Node 侧车管理 PostgreSQL，复杂度高、风险集中在第一阶段。
5. Electron 能与 `electron-builder` 的 NSIS 安装器、桌面/开始菜单快捷方式、图标、版本号、按用户安装、卸载器和 `electron-updater` 更新机制直接配合；后续自更新与签名路径成熟。

## 2. 现有项目审计

### 2.1 技术栈

| 层 | 现状 | 证据 |
|---|---|---|
| 前端 | React 19.3.1 + Next.js 16.5.3 App Router | `package.json` |
| 后端 | Next.js Route Handlers，全部 Node runtime | 58 个 `app/api/**/route.ts`，均声明 `runtime = "nodejs"` |
| 页面 | 28 个 `page.tsx` | 首页、双端工作台、账号、反馈、运营、法律页等 |
| 数据库 | PostgreSQL；本地开发用 `embedded-postgres@19.0.0-beta.20` | `scripts/db-server.mjs`、`embedded-postgres` |
| 数据库结构 | 当前迁移 `001`–`009`；约 31 张表 | `db/migrations/` |
| AI | DeepSeek Chat Completions，Key 仅服务端环境变量读取 | `lib/server/deepseek.ts`、`lib/server/ai-telemetry.ts` |
| 认证 | 自建 Cookie 会话、bcrypt、邮箱验证、登录限流、管理员 MFA、审计 | `lib/server/auth.ts`、`mfa.ts`、`request-security.ts` |
| 文件解析 | `mammoth`（DOCX）与 `unpdf`（文本型 PDF） | `package.json`、`lib/resume-parser/` |
| 邮件 | `nodemailer`；未配置 SMTP 时 fail-closed | `lib/server/email.ts` |
| 测试 | 单元、API、Chrome E2E、真实 DeepSeek；当前 58 项确定性测试 | `tests/`、`test-results/` |
| 启动方式 | 手动运行 `pnpm dev`、`pnpm build` + `pnpm start`、`pnpm db:start` | `package.json`、`scripts/` |

### 2.2 现有启动与运行路径

当前本地运行流程：

1. `pnpm db:start` 启动 embedded PostgreSQL，默认使用 `.env.local` 的 `DATABASE_URL`，数据目录为项目内 `.data/postgres`，端口通常是 `55432`。
2. `pnpm db:migrate` 读取环境变量，依次执行 `db/migrations/*.sql`。
3. `pnpm dev` 或 `pnpm build` + `pnpm start` 启动 Next.js，默认监听本机。
4. 后端通过 `pg` 连接 PostgreSQL；AI 通过服务端 `DEEPSEEK_API_KEY` 访问 DeepSeek。
5. 没有 Git、没有桌面进程管理、没有安装器；所有步骤由用户手动执行命令行。

桌面化必须解决以下耦合：

- `scripts/db-server.mjs` 使用 `process.cwd()`、`.env.local`、固定数据目录 `.data/postgres`；
- `scripts/db-migrate.mjs`、备份脚本和运维脚本也使用 `process.cwd()`、`.env.local`；
- Next.js 尚未配置 `output: "standalone"`；
- 生产模式要求 `APP_ORIGIN`； Cookie 在 `NODE_ENV=production` 时默认 `Secure`；
- 生产模式默认要求邮箱验证和邀请码；桌面离线用户需要本地注册体验；
- `DeepSeek API Key` 当前只从进程环境变量读取，尚无用户配置界面。

### 2.3 依赖与体积

| 依赖/平台包 | 实测/可见情况 | 桌面影响 |
|---|---|---|
| `embedded-postgres` | MIT；`@embedded-postgres/windows-x64` 约 **109.8 MB** | 必须随应用分发；含原生 PostgreSQL 进程文件，需 asar 解包/extraResources 处理 |
| `next` | 16.5.3；`node_modules/next` 约 189.6 MB（开发/构建依赖，不代表运行时体积） | 需使用 `output: "standalone"` 只打包运行时追踪到的文件 |
| Electron | 需在第二步锁定实际稳定版本 | 自带 Chromium + Node；Windows 10/11 x64，无需用户安装 Node 或 WebView2 |
| `pg`、`bcryptjs`、`mammoth`、`unpdf`、`nodemailer` | 纯 JS/可随 standalone 追踪 | 复用，不重写 |
| `playwright-core` | 仅 devDependency | 不进入安装包 |

预估：Electron + Node 运行时 + standalone Next + PostgreSQL Windows 二进制，安装包/IPC 资源量级约 **200–300 MB**（需在第二步实测）；PostgreSQL 原生二进制本身约 110 MB，是体积主要组成部分之一。

### 2.4 现有安全边界

- 所有写请求有 Origin/同源校验；生产必须显式配置 `APP_ORIGIN`。
- 会话 Cookie `HttpOnly`、`SameSite=Lax`；生产默认 `Secure`。
- JSON 512KB / 上传 11MB 请求限制，DOCX ZIP/PDF 资源限制。
- 登录、注册、找回密码、AI、上传、运营写接口均使用 PostgreSQL 共享限流。
- 管理员 MFA、恢复码、审计日志、不可变流水、权限与角色隔离已存在。
- DeepSeek Key 只在服务端读取；前端构建产物与测试日志扫描无密钥。

这些能力必须在桌面模式继续保留；桌面化只增加本地进程管理和配置入口，不替代或绕过认证、权限、审计与数据隔离。

## 3. 方案比较：Tauri vs Electron

### 3.1 方案 A：Tauri 2

可能架构：

- Tauri（Rust）加载 WebView2；
- 额外打包 Node 24 Windows x64 sidecar；
- Node sidecar 启动 Next standalone 服务与 `embedded-postgres`；
- Tauri 管理 sidecar 生命周期与安装/更新。

优点：

- Tauri 壳本身体积小；
- Rust 进程和 WebView2 可提供较强的系统集成；
- NSIS/WiX 安装器、签名与更新机制可用。

对本项目的主要问题：

1. Next.js 服务端无法直接由 WebView2 提供；仍要随包附带 Node 运行时。
2. `embedded-postgres` 是 Node 包，仍要 Node sidecar 管理 PostgreSQL；Tauri 只是额外增加 Rust 外壳与 IPC 层，不能减少核心运行时。
3. Windows 10 可能缺少 WebView2 Runtime；需要引导安装或额外打包 Runtime，安装失败面比 Electron 自带 Chromium 大。
4. 需要维护 Rust 工具链、Tauri 配置、Node sidecar 配置、SQL/资源路径和两套进程生命周期。
5. 当前项目是 TypeScript/Node 技术栈；Electron 允许同一语言完成桌面主进程，降低维护成本。

### 3.2 方案 B：Electron

架构：

- Electron 主进程（Node）负责单实例、数据目录、PostgreSQL、Next standalone 子进程、窗口、菜单、更新；
- 本地只监听 `127.0.0.1` 的 Next standalone 服务；
- Renderer 为 Chromium，加载 `http://127.0.0.1:<port>`；
- `electron-builder` 生成 NSIS 安装器；
- `electron-updater` 提供更新通道。

优点：

1. 直接复用 Node/Next 服务端与 PostgreSQL 包，不重写 58 个 API。
2. 主进程原生管理子进程生命周期、文件路径、端口、窗口、托盘/菜单和文件对话框。
3. Windows 10/11 x64 自带 Chromium/Node，不依赖 WebView2 Runtime 或用户安装 Node。
4. NSIS 按用户安装、快捷方式、图标、卸载提示、文件关联和自动更新生态成熟。
5. 同一 TypeScript/JavaScript 技术栈，便于现有测试和 CI 复用。

缺点/代价：

- Electron 壳和安装包较大（但 PostgreSQL 本身已约 110 MB，Tauri 最终也需要 Node + PostgreSQL）。
- 必须认真加固 Electron 安全（`nodeIntegration:false`、`contextIsolation:true`、sandbox、导航白名单、preload 最小权限）。
- 未签名的安装包可能触发 SmartScreen；自动更新/长期分发需要用户提供代码签名证书。
- 原生二进制与 Next standalone 需要做打包验证（asar 解包、资源路径、Node 版本）。

### 3.3 结论

**选择 Electron。** 关键理由不是“壳更小”，而是当前项目必须携带 Node 服务端与 Node 管理的 PostgreSQL；Electron 把这些运行时直接纳入自身，而 Tauri 仍需额外 sidecar，复杂度和失败点更高。Tauri 的轻量优势在本题中被 PostgreSQL/Node 依赖大幅抵消。

## 4. 推荐架构

### 4.1 进程与数据流

```text
Electron Main (Node)
  ├─ 单实例锁 / 数据目录 ACL / 配置读取
  ├─ 选择空闲回环端口，管理本地会话 token
  ├─ embedded PostgreSQL（127.0.0.1，随机/可用端口，独立 data 目录）
  ├─ 自动迁移 db/migrations（001–009+）
  └─ 启动 Next standalone（Node 子进程）
       └─ 只监听 127.0.0.1:<port>
            ├─ 现有 58 个 API 与 28 个页面
            ├─ 连接本地 PostgreSQL
            └─ 读取主进程注入的运行时环境（含用户 DeepSeek Key）

Electron Renderer (Chromium/BrowserWindow)
  └─ http://127.0.0.1:<port>
       └─ 通过 preload 暴露的窄 IPC：
            API Key 配置/状态、备份、恢复、更新、关于
```

### 4.2 运行模式

保留原有 Web 运行模式：

- `pnpm dev`、`pnpm start`、`.env.local`、现有部署脚本继续可用；
- 现有 58 项确定性测试和 4 项真实 AI 测试作为回归基线；
- 桌面新增功能放在 `desktop/`、桌面构建脚本和少量 `DESKTOP_MODE` 条件分支中，不删除网页版。

桌面模式新增环境（由主进程生成/注入，不写入安装包源码）：

- `DESKTOP_MODE=true`
- `DESKTOP_ACCESS_TOKEN=<每次启动随机 token>`（若采用本地会话保护）
- `APP_ORIGIN=http://127.0.0.1:<port>`
- `DATABASE_URL=postgresql://...@127.0.0.1:<dbport>/ai_recruit_desktop`
- `DATABASE_SSL=false`
- `TRUST_PROXY_HEADERS=false`
- `MFA_ENCRYPTION_KEY=<每安装随机密钥>`
- `BETA_INVITE_REQUIRED=false`（本机用户注册不需要外部邀请码；邀请码功能保留但不强制）
- `EMAIL_VERIFICATION_ENFORCED=false`（离线本机默认不强制邮箱验证；若提供可选 SMTP 配置可再开启）
- `ADMIN_MFA_REQUIRED` 维持可配置；本机默认管理员不预置，MFA 能力保留
- `AI_GLOBAL_DAILY_BUDGET_CNY` / `AI_USER_DAILY_BUDGET_CNY` 采用安全默认并可在设置中调整

待产品确认的关键桌面策略（建议默认值见括号）：

1. **本地计费/点数模式**：建议桌面默认 `BILLING_MODE=off`，因为 API 费用由用户自己的 DeepSeek 账户承担；仍保留 AI 用量/成本遥测和预算保护，不把“内测点数”当作桌面使用限制。若保留 `enforce`，必须提供本地管理员/体验点数配置，否则用户体验会被 40 点月额度阻断。
2. **邮箱验证与找回密码**：建议默认不强制邮箱验证、不依赖 SMTP；本地账号注册/登录/角色隔离保留。若用户需要邮件验证或密码找回，可在高级设置中提供可选 SMTP 配置，不要求首版默认。
3. **管理员后台**：普通桌面用户默认只有 seeker/recruiter；`/ops`、MFA、审计继续保留，不自动创建管理员。若需要本机运营管理员，提供受控的桌面维护入口。

### 4.3 本地服务启动顺序

1. `app.requestSingleInstanceLock()`；已有实例则聚焦现有窗口后退出。
2. 解析并创建用户数据目录，设置 ACL。
3. 读取安全配置（API Key、可选的用户设置）并生成每安装/每启动密钥。
4. 启动本地 PostgreSQL：
   - 不存在 `PG_VERSION`：调用 `embedded.initialise()` 首次初始化；
   - 选择一个仅回环可用的空闲端口；
   - 存储/复用随机数据库密码；
   - `listen_addresses=127.0.0.1`，`scram-sha-256`；
   - 启动后创建 `ai_recruit_desktop`（如不存在）。
5. 启动迁移：记录迁移前版本，必要时自动生成迁移前备份；执行 `001`–`009+`；失败则停止启动并显示可操作错误，不继续开放 UI。
6. 启动 Next standalone 子进程，注入运行时环境，绑定 `127.0.0.1` 的随机端口。
7. 轮询 `/api/health` 直到 `database: ok`；超时则显示诊断信息并安全退出。
8. 创建 BrowserWindow，加载本地 URL；显示加载遮罩，失败进入诊断页。

### 4.4 安全停止与崩溃恢复

- 退出顺序：阻止新请求/关闭窗口 → 通知 Next 子进程优雅退出 → 等待/超时后结束子进程树 → 停止 PostgreSQL（`embedded.stop()` / 检查点）→ 释放端口和锁 → 退出。
- `window-all-closed`、`before-quit`、`will-quit` 以及 Windows 注销/关机事件均需覆盖。
- 异常崩溃时，Windows 进程可能残留；下次启动先检测 `postmaster.pid` 与端口占用，不盲目删除锁文件，优先按 PostgreSQL 恢复流程处理或提示恢复。
- 应用关闭后不保留后台服务、自启动、计划任务或常驻端口；用户不需要命令行。
- 同一数据目录只允许一个实例，避免两个 PostgreSQL/Next 同时写数据库。

## 5. 本地数据与安全设计

### 5.1 数据目录

建议使用当前 Windows 用户私有的 `%LOCALAPPDATA%\AI Recruit\`，而不是项目目录 `.data`：

```text
%LOCALAPPDATA%\AI Recruit\
  data\postgres\        PostgreSQL 数据目录（独立用户）
  config\              安全配置/加密 Blob（API Key、MFA 密钥）
  logs\                应用/服务日志（脱敏、轮转）
  backups\             自动迁移前备份（可选）
  runtime\             本次运行端口/临时文件（不存明文 Key）
```

应用安装文件位于 `%LOCALAPPDATA%\Programs\AI Recruit\`（按用户安装，不要求管理员权限）。不同 Windows 用户拥有不同 `%LOCALAPPDATA%`，即天然独立数据库；同一 Windows 用户下的多个 AI Recruit 账号仍通过原有 owner_id、角色和会话隔离数据。

### 5.2 文件和数据库权限

- 在创建数据/配置目录后显式检查并收紧 ACL：当前 Windows 用户完全控制，SYSTEM 保留，去除其他普通用户/Everyone 访问。
- PostgreSQL 仅监听 `127.0.0.1`，启用随机本地密码与 `scram-sha-256`；不创建远程监听规则、不开放 Windows 防火墙入站。
- API Key 使用 Electron `safeStorage`（Windows DPAPI）加密保存，或由主进程通过安全存储保存；不写数据库、不写 `.env`、不写日志、不返回 Renderer。`safeStorage` 不可用时 fail-closed，不降级明文。
- 安装包/ASAR/standalone 中不得包含 `.env.local`、`.env.production` 或开发者 Key。Next standalone 可能复制构建环境变量文件，构建脚本必须删除并做密钥扫描断言。
- 日志只记录 requestId、事件名、错误码、路径和耗时；不记录 API Key、Cookie、数据库密码、简历正文或提示词。

### 5.3 本地服务访问边界

- Next 只绑定 `127.0.0.1`，绝不使用 `0.0.0.0` / `::` / 局域网地址。
- 不接受公网或局域网访问，不创建 Windows 防火墙入站规则。
- 额外建议：主进程每次启动生成随机 `DESKTOP_ACCESS_TOKEN`，通过 `proxy.ts` 的桌面模式下校验请求头；Electron 的会话通过 `session.webRequest.onBeforeSendHeaders` 注入，不让 Renderer/URL/日志暴露 token。这样同一台电脑上的其他进程/用户不能直接访问本机 HTTP 服务，仍需经过应用授权。
- 原有同源校验、登录、角色隔离、限流、管理员 MFA、审计继续保留；桌面模式不关闭认证，也不把角色校验替换为“本机即管理员”。
- BrowserWindow 使用 `contextIsolation:true`、`nodeIntegration:false`、`sandbox:true`，禁止导航到任意外部 URL；外部链接只由系统浏览器打开。

### 5.4 DeepSeek API Key 配置

安全界面：

- 在 `/account` 增加桌面专用“DeepSeek API 配置”区域（仅 `window.aiRecruitDesktop` 存在时显示）。
- 输入框 `type=password`，提交只通过 preload IPC 发送给 Electron 主进程，不经过 HTTP、不写 localStorage、不进入 React 状态持久化。
- 主进程调用 `safeStorage.encryptString` 保存加密 blob；后续启动解密并仅通过环境变量注入 Next 子进程。
- 保存后重启 Next 子进程使新 Key 生效，等待健康检查；UI 只显示“已配置/未配置/最后更新时间/掩码”，不提供读取完整 Key 的接口。
- 提供“测试连接”（建议后端用临时环境调用 DeepSeek 余额/模型检查，返回成功/失败，不返回 Key）与“清除 Key”。
- 显示明确费用说明：**调用费用由用户自己的 DeepSeek 账户承担，AI Recruit 不代付、不转售 API Key；桌面安装包不包含任何 Key。**
- 现有真实 AI 服务、校验、重试、遥测、成本/预算和失败不扣点逻辑保持不变；不得用模拟结果替代真实调用。

### 5.5 本地备份、恢复与迁移

建议在应用菜单/账户页提供：

1. **备份**：停止/暂停写入后调用全量逻辑备份（复用现有 `backup-database.mjs` 思路，包含全部业务表和 `bytea`），保存为带版本号/时间戳的 JSON 到用户选择的路径；提醒备份包含简历等敏感数据；不备份 API Key。
2. **恢复**：确认后先自动做安全备份 → 停止 Next 服务 → 在本地 PostgreSQL 创建临时恢复库 → 恢复并迁移/校验 → 切换数据库（保留回滚点）→ 重启服务 → 健康检查；失败自动回退到原库。
3. **迁移/换机**：导出上述备份，在新电脑通过桌面版“恢复备份”导入；不依赖中央服务器。
4. **升级迁移**：应用启动自动按 `schema_migrations` 执行新 SQL；迁移前自动备份；迁移失败不启动业务服务并保留原数据。
5. **原生库备份**：除 JSON 外可保留 PostgreSQL 数据目录快照/文件复制方案作为本机完整备份，但跨机器迁移以 JSON 格式为准，避免直接复制不同 PostgreSQL 版本的 data dir。

### 5.6 卸载与数据保留

- 使用 NSIS 按用户安装；安装时创建桌面快捷方式、开始菜单快捷方式，不要求管理员权限。
- 卸载前先优雅关闭应用/Next/PostgreSQL；安装器检测运行中的实例。
- 卸载程序增加**明确的选择提示**：保留用户数据（默认）/删除用户数据。仅在用户明确选择删除时移除 `%LOCALAPPDATA%\AI Recruit` 数据目录；用户自行保存到其他位置的备份不删除。
- 卸载文档说明：仅卸载程序不会自动删除数据；重新安装可继续使用保留的数据；删除数据不可恢复。

## 6. 安装包、图标、版本与更新

### 6.1 安装包

- 构建工具：`electron-builder`，目标 Windows x64，NSIS 安装程序。
- 目标文件名：`AI-Recruit-Setup.exe`（`artifactName` 固定为用户要求的名称；同时在 About/安装信息展示 `version`）。
- 首次桌面版本号建议 `1.0.0`（`package.json` 语义版本；当前 `0.1.0` 需在实施时决定是否作为内测版本号）。
- 安装方式：按用户安装（`perMachine:false`），不要求 UAC/管理员；开始菜单和桌面快捷方式可选默认勾选。
- 应用 ID 建议：`com.airecruit.desktop`。
- 图标：由现有 `app/icon.svg` 品牌图形制作多尺寸 `build/icon.ico`（16/24/32/48/64/128/256），并在窗口、任务栏、快捷方式、卸载器统一使用。
- 代码签名：本机没有签名证书；未签名安装包可能触发 SmartScreen。正式对外分发前需用户提供代码签名证书；测试报告需记录签名状态。

### 6.2 更新方案

- 主进程集成 `electron-updater`（或等价的签名更新机制），支持启动检查更新、菜单手动“检查更新”、更新前自动备份数据库、更新失败回退到上一版本。
- 生成 `latest.yml` 与更新元数据；更新必须通过 HTTPS 分发。
- 更新源可由用户后续配置（GitHub Releases、企业 HTTPS 静态文件或云存储），**不需要 AI Recruit 自己运行公网业务服务器**。
- 签名要求：Windows 自动更新和降低 SmartScreen 风险需要签名证书；无签名阶段提供手动下载 `AI-Recruit-Setup.exe` 覆盖安装方式，并在文档中明确。
- 更新前必须完成当前版本数据备份；数据库迁移只增不破坏，回滚应用版本时不得回滚删除新表/列。

## 7. 需要修改/新增的代码范围

### 7.1 桌面壳（新增）

- `desktop/main.*`：单实例、数据目录、生命周期、PostgreSQL、Next 子进程、端口/Token、菜单/托盘/更新/备份恢复/错误页。
- `desktop/preload.*`：最小白名单 IPC（API Key、备份/恢复、更新、关于）；不暴露 Node/文件系统给页面。
- `desktop/runtime/*`：启动 PostgreSQL/迁移/Next、健康检查、退出清理、崩溃恢复、日志。
- `desktop/package` 或根 `package.json` 的 `desktop:*` 脚本与 `electron-builder` 配置。
- `build/icon.ico`、安装器 NSIS 自定义脚本（卸载保留/删除数据提示）。

### 7.2 Web 项目的桌面适配（最小、不破坏网页版）

- `next.config.ts`：在桌面构建环境启用 `output: "standalone"`；Web 构建保持现有行为。
- 新增桌面构建脚本：使用独立 dist 目录（如 `.next-desktop`）、复制 standalone 静态资源、删除/拒绝 `.env*` 文件、执行密钥扫描。
- `lib/server/auth.ts`：为桌面 HTTP 回环场景提供显式 Cookie Secure 开关（若 Electron 实测需要；默认 Web 生产不变）。
- `lib/server/deepseek.ts`：保持服务端读取环境变量；确认子进程重启可切换 Key。
- `proxy.ts`：桌面模式可选的每启动 token 校验；Web 模式不变。
- 少量桌面提示 UI（API Key 配置、本地模式说明、备份/恢复/卸载提示）；不重写业务流程。
- 可选：桌面模式的计费/邮箱/邀请码展示文案（待第 4.2 节策略确认）。

### 7.3 不修改

- 不修改评分公式、五维权重、状态计分、证据校验规则、招聘规则；
- 不重写 `lib/server` 的业务逻辑；
- 不把 PostgreSQL 换为 SQLite；
- 不删除 Web 版本或现有 `.env`/数据库/迁移；
- 不把开发者 API Key 写入安装包或前端。

## 8. 实施阶段与交付计划

### 第一阶段（本次已完成）

- 审计项目、评估 Tauri/Electron、确定架构、输出本计划；
- 不修改业务代码、不生成安装包。

### 第二阶段：桌面运行时与构建

1. 引入 Electron/electron-builder（锁定稳定版本），搭建 `desktop/` 主进程与 preload。
2. 桌面专用 standalone 构建；验证 Next 16.5.3 standalone 在隔离目录运行，全部 58 API/28 页面可用。
3. 本地 PostgreSQL 管理：数据目录、首次初始化、随机端口/密码、自动迁移、健康检查、退出清理、单实例。
4. 本地安全：ACL、回环绑定、token、浏览器安全设置、日志脱敏、API Key safeStorage UI。
5. 数据备份/恢复/迁移与升级前备份。
6. 桌面策略确认（计费、邮箱验证、管理员）并实现最小 UI。
7. 构建 NSIS 安装器、图标、版本、卸载保留数据提示。
8. 更新配置与文档。

### 第三阶段：安装与验收测试

- 纯净 Windows 10/11 x64 用户环境（最好虚拟机）安装、启动、首次初始化；
- 桌面/开始菜单快捷方式、图标、版本号、无命令行启动；
- 关闭窗口/任务管理器/系统注销时进程与端口清理；
- 单实例、重复启动、残留进程恢复；
- 注册/登录/角色隔离/数据持久化；
- 求职者和招聘方完整业务流程；
- 真实 DeepSeek Key 配置、真实 AI 调用、失败/取消不扣费、成本展示；
- API Key 不出现在安装包、前端、localStorage、日志和备份；
- 本地服务只监听 `127.0.0.1`，局域网不可访问，token 外访问被拒绝；
- 本地数据备份、恢复、跨用户迁移、升级迁移；
- 卸载保留/删除数据、重装恢复、更新检查；
- 现有网页版 58 项确定性回归和真实 AI 回归保持通过；
- 形成完整测试报告与安装/卸载/备份/API Key 说明。

## 9. 验收标准（桌面版）

1. 用户只需运行 `AI-Recruit-Setup.exe` 安装，不需要安装 Node、PostgreSQL、命令行或开发者环境。
2. 首次启动自动初始化独立本地数据库并完成迁移，无手工命令。
3. 退出应用后 Next/PostgreSQL 进程安全停止，无后台常驻端口。
4. 本地服务只监听 `127.0.0.1`，不允许公网/局域网访问；权限/审计/MFA 能力不缺失。
5. 注册、登录、seeker/recruiter 角色权限、账号数据隔离、导出/注销/反馈/管理审计等现有能力保持可用。
6. 所有真实 DeepSeek AI 功能可用，Key 由用户通过安全界面配置，只由本地后端读取；无模拟/伪造结果；无内置 Key。
7. 安装包、用户数据、API Key 存储和日志的权限符合本机单用户安全要求。
8. 数据可备份、恢复、迁移；升级不破坏数据；卸载明确询问保留/删除。
9. 有桌面快捷方式、应用图标、版本号、安装卸载流程，并形成 `AI-Recruit-Setup.exe` 与全部说明/测试报告。
10. 网页版本仍可构建、测试和使用，核心招聘规则不变。

## 10. 主要风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| `embedded-postgres` 为 beta 版且约 110MB 原生包 | 打包/启动失败、体积大 | 第二阶段先在干净目录/打包后实测；锁定版本、asar 解包、随机端口、数据目录 ACL；必要时降级为官方 PostgreSQL 二进制 + `pg_ctl`（SQL 与业务不变） |
| Next standalone 打包漏文件/环境变量 | 页面或 API 在安装后 404/RSC 报错/密钥泄露 | 构建后检查 `.next-desktop/standalone`、复制 static/public、删除 `.env*`、扫描密钥；在无源码目录运行安装包测试 |
| Electron 的 Node 版本与 Next 要求 | server.js 运行不兼容 | 当前 Next 要求 Node >=20.9；先验证 Electron 内置 Node；兼容性不足则随包附带官方 Node 24 LTS 作为 sidecar |
| PostgreSQL 残留进程/锁 | 再次启动失败或端口冲突 | 主进程优雅停止、子进程树清理、单实例锁、崩溃恢复与日志；不盲目删除 `postmaster.pid` |
| 本地 HTTP + Secure Cookie / APP_ORIGIN | 登录 Cookie 无法保存或写请求被拒 | Electron 实测 Cookie；必要时桌面模式显式 `COOKIE_SECURE=false`，仍保留 HttpOnly/SameSite/同源校验；`APP_ORIGIN` 指向本次回环地址 |
| API Key 泄露 | 用户 Key 被前端/日志/安装包读取 | `safeStorage`、IPC 最小白名单、不写 HTTP/localStorage/日志、构建扫描、安装包无 `.env`；不内置开发者 Key |
| 未签名安装包 | SmartScreen 警告、自动更新受限 | 首版内部测试记录未签名限制；正式分发提供代码签名证书；更新使用 HTTPS + 签名 |
| 本地数据丢失 | 用户简历/记录丢失 | 迁移前自动备份、手动备份/恢复、恢复前安全快照、保留旧 DB 回滚点、卸载默认保留 |
| 桌面模式改变原内测计费/邮箱语义 | 用户被 40 点或邮箱验证阻断 | 第二阶段先确认并实现桌面策略；建议 API 费用由用户 DeepSeek 承担、`BILLING_MODE=off`、不强制邮箱验证 |
| 多版本/升级兼容 | 旧数据被新迁移破坏 | 只追加迁移、启动前备份、迁移失败不启动 UI、保留回滚点、自动化升级测试 |

## 11. 第一阶段确认项

实施第二步前请确认（不确认则按推荐默认值执行）：

1. **AI 费用/点数**：建议桌面模式 `BILLING_MODE=off`，费用由用户自己的 DeepSeek 账户承担，保留成本遥测与预算保护；是否同意？
2. **邮箱验证/找回密码**：建议桌面本地模式默认不强制邮箱验证、不依赖 SMTP；是否需要首版内置可选 SMTP 配置界面？
3. **管理员/运营后台**：建议普通桌面用户不自动创建管理员，保留 `/ops` 与 MFA 能力；是否需要本机“管理员维护入口”？
4. **更新方式**：首版可交付未签名安装包 + 手动更新；正式自动更新需要更新源 HTTPS 与代码签名证书，是否已有渠道/证书？
5. **系统测试环境**：第三步验收最好在 Windows 10 x64 与 Windows 11 x64 的干净用户环境/虚拟机中进行；当前工作机只能验证一个 Windows 版本，是否需要提供额外虚拟机？
6. **版本号/产品名**：建议 ProductName `AI Recruit`，AppId `com.airecruit.desktop`，首版版本 `1.0.0`，安装包固定名 `AI-Recruit-Setup.exe`；是否确认？

---

**第一步结论：采用 Electron，保留 Web 版本和全部现有业务代码，用 Next standalone + 本地 embedded PostgreSQL + 安全 IPC/Key 配置 + NSIS 安装器实现 Windows 桌面版。待确认上述 6 项后进入第二步。**
