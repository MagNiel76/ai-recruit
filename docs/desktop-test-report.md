# AI Recruit Windows 桌面版完整测试报告

- 报告日期：2026-12-30（Asia/Shanghai）
- 交付版本：AI Recruit 1.0.0，Windows x64
- 安装包：[AI-Recruit-Setup.exe](../dist-desktop/AI-Recruit-Setup.exe)
- 用户文档：[Windows 桌面版使用说明](desktop-user-guide.md)
- 测试环境：Windows 10 x64（10.0.19045）；Electron 45.8.2（Node 24.24.0）；Next.js 16.5.3；embedded-postgres 19.0.0-beta.20；当前 DSH Windows 受限会话。没有在 Windows 11 实机复测。

## 1. 交付结论

1. Windows x64 NSIS 安装包已真实构建成功，**不是跳过 NSIS 或伪造成功**；最终构建命令退出码为 0。
2. 最终安装包已从普通用户目录实际安装到当前用户，安装目录、开始菜单/桌面快捷方式、Windows 卸载登记、应用启动、本地 PostgreSQL 初始化、9 个迁移、真实 DeepSeek 调用、桌面备份/恢复、重启持久化、单实例、回环 token/LAN 隔离、卸载保留数据、重装、清除 Key、卸载删除数据均已实际执行。
3. 最终安装包文件：
   - 路径：`C:\Users\Magnus\Documents\deepseek-harness\default-workspace\dist-desktop\AI-Recruit-Setup.exe`
   - 大小：240,224,384 字节（约 229.1 MiB）
   - SHA-256：`ACB0E56166735A2A71181237D412D00D9EB0B4AA5F4B6944175E0131B0E07076`
   - 版本：AI Recruit 1.0.0（ProductVersion 1.0.0.0）
   - 签名：NotSigned（未签名）
4. 网页版确定性回归通过：单元 15/15、API 31/31、E2E 12/12，共 **58/58**；`tsc --noEmit` 通过。
5. 网页版真实 AI 回归最终完整复跑 **4/4 通过**，退出码 0；此前首轮和一次单用例复测曾出现 DeepSeek 上游返回结构不符合既定 JSON 契约（`INVALID_OUTPUT`），经隔离确认不是代理、认证或桌面化改动导致，最终全量复跑恢复全绿。详见第 9 节。

## 2. 安装包与构建

### 2.1 构建命令

```powershell
pnpm desktop:dist
```

最终完整构建执行了：

1. `node scripts/build-desktop.mjs`：构建桌面 Next standalone 产物，复制静态资源和 `db/migrations` 到 `desktop-runtime`，删除运行资源中的 `.env*` 文件，并保护/恢复 `tsconfig.json` 与 `next-env.d.ts`；
2. `node scripts/build-installer.mjs`：设置项目内构建临时目录，调用 electron-builder 26.18.0 的 NSIS target，最终生成 `dist-desktop\AI-Recruit-Setup.exe`；
3. 收尾：生成 block map（未启用自动更新源，没有发布）。

最终构建日志：`test-results/desktop-dist-final-2.log`。电子打包提示 `asar usage is disabled`，这是为修复 native `initdb` 路径做的有意配置，不是构建失败。

### 2.2 最终安装包结构核验

- `resources\app\desktop\main.mjs` 存在；
- `resources\runtime\server\server.js` 存在；
- `resources\runtime\migrations` 包含 `001`–`009`；
- `resources\app\node_modules\@embedded-postgres\windows-x64\native\bin\initdb.exe` 存在；
- 最终配置 `asar: false`，因此 `resources\app.asar` 不存在，主进程依赖是真实文件目录；
- 在 `dist-desktop` 和 `desktop-runtime` 中旧安装包曾生成 `app.asar`，最终包不再包含。

### 2.3 构建过程根因一：NSIS 子进程的 TEMP/TMP

初始失败及定位过程：

1. 首次运行 electron-builder 时 GitHub 下载 NSIS/7zip 中间工具超时（`connect ETIMEDOUT 20.205.243.166:443`），这与桌面代码无关；改用可达的 `registry.npmmirror.com` electron-builder binaries 镜像后工具下载完成。
2. 随后 NSIS 编译阶段报错：
   `dist-desktop\AI-Recruit-Setup.exe process failed 2`。
3. 检查发现 electron-builder 26.18.0 启动中间卸载器时给子进程的 env 只有 `{ __COMPAT_LAYER: "RunAsInvoker" }`，当前受限会话的系统临时目录（`C:\Users\Magnus\AppData\Local\Temp\dsh-...`）不能支撑 NSIS 中间安装器，同一中间安装器退出码为 2。
4. 对照实验（保留同一编译产物，只改 TEMP/TMP 与调用环境）：
   - 默认 DSH TEMP/TMP：`EXIT 2`，未生成卸载器；
   - 项目内 `test-results\nsis-temp` 临时目录：`EXIT 0`，成功生成 `AI-Recruit-Setup.__uninstaller.exe`。
5. 修复：
   - `scripts/build-installer.mjs` 把 `TEMP`/`TMP` 指向项目内 `.desktop-build-tmp`（不依赖当前系统临时目录权限）；
   - `scripts/electron-builder-env-fix.cjs` 在构建进程中给 Builder 子进程合并完整的系统环境变量，并在构建中间阶段清理上一次失败的中间卸载器。
6. 在该修复后执行 `pnpm desktop:dist`，最终构建退出码 0，安装包真实生成。

### 2.4 构建相关检查清单（用户要求逐项）

| 检查项 | 结果 |
|---|---|
| Windows TEMP/TMP 是否有效 | 当前 DSH 会话的 `TEMP/TMP=...\Temp\dsh-EUOFom` 对普通进程可读写，但不能满足 NSIS 中间安装器；已改为项目内可写临时目录。 |
| 临时目录存在、读写权限 | `.desktop-build-tmp`、`test-results\nsis-temp` 写入探针通过；普通用户 Temp 目录在 Medium 完整性用户上下文写入正常。 |
| C 盘/输出目录空间 | 清理前 C 盘约 2.05 GB 空闲，最终产物构建后约 9 GB 空闲；不足以成为本次失败原因。最终安装包 240,224,384 字节。 |
| NSIS/makensis/winCodeSign 缓存 | `7zip@1.0.0` 6 文件、`nsis-3.0.4.1` 345 文件、`nsis-resources-3.4.1` 24 文件存在；`winCodeSign-2.6.0` 缓存缺失，但本次不签名，构建流程按“no code signing certificate configured, signing is skipped”继续。 |
| Windows Defender/安全软件 | 当前会话调用 `Get-MpComputerStatus`、`Get-MpThreatDetection` 均返回“拒绝访问”，无法读取 Defender 状态；安装包无 Zone.Identifier/下载阻断标记，最终文件通过 SHA-256 与完整扫描。未声称已排除所有安全软件干扰。 |
| 是否改为项目内临时目录 | 是，最终构建脚本使用 `.desktop-build-tmp`。 |
| 是否清理损坏缓存 | 没有证据表明工具缓存损坏；未删除 NSIS/下载缓存。清理了旧 `dist-desktop`、失败测试安装目录和完整构建临时文件，未删除项目源码、业务数据库或用户数据。 |
| 重新执行 Windows 构建 | 执行的是 Windows x64 构建，最终 `pnpm desktop:dist` 退出码 0。 |
| 完成后检查文件存在和大小 | `dist-desktop\AI-Recruit-Setup.exe` 存在，240,224,384 字节，SHA-256 与安装使用的 staged 文件一致。 |
| 实际安装、启动、卸载 | 已执行；见第 3–8 节。 |

### 2.5 安装版启动卡住的根因二：ASAR native 路径

在第一次最终安装包（asar=true 的早期构建）上，安装成功但应用停在启动画面。日志停在 `desktop_boot_started`，并留下 `runtime\tmp\pg-password-*.txt`，PostgreSQL 数据目录为空。

定位证据：

1. 手动用安装包内 `initdb.exe` 对带空格/无空格的数据目录和 Node `spawn` 对照，均约 12 秒成功初始化；
2. 用安装版 Electron 的 Node 运行时探测 ASAR 内模块：

```text
asarInitdb:
C:\Users\Magnus\AppData\Local\Programs\AI Recruit\resources\app.asar\node_modules\@embedded-postgres\windows-x64\native\bin\initdb.exe
asarSpawn: ENOENT
unpackedSpawn: code 0, initdb (PostgreSQL) 19.0
```

3. `embedded-postgres` 在 `app.asar` 虚拟路径下计算 `initdb` 路径；Windows `CreateProcess` 不能启动 ASAR 虚拟路径中的可执行文件。该库又没有监听子进程 `error` 事件，Promise 不 settle，应用一直停在 splash。
4. 修复：`electron-builder.yml` 设置 `asar: false`，去掉仅针对 ASAR 的 `asarUnpack`，让主进程依赖与 native 二进制均位于 `resources\app` 的真实目录。
5. 该修复不关闭 Electron 渲染沙箱、节点隔离/IPC 隔离或回环 token；最终安装版无 `--no-sandbox` 参数启动成功。

### 2.6 其余桌面化修复（本轮之前或同期完成）

- `desktop/main.mjs`：ACL 改为只读检查（不再重写 ACL 导致配置无法读取）；加入 `tempDir`；为对话框统一封装（便于测试与复用）；单实例/安全退出；
- `desktop/runtime/database.mjs`：临时目录显式传入并在结束后恢复环境变量；本地 PostgreSQL 使用私有 `runtime/tmp`；
- `desktop/runtime/backup.mjs`：恢复前清空将被导入的表，解决新恢复库由迁移写入内置方案/价格种子数据造成的主键冲突。该修复由实际恢复成功验证；
- `proxy.ts`：Next 16 的 matcher 改为静态全路由匹配（排除静态资源），token 校验只在 `DESKTOP_MODE=true` 生效；
- `scripts/build-desktop.mjs`：Windows 下解引用复制避免 symlink EPERM；构建前后恢复 `tsconfig.json`/`next-env.d.ts`；剔除 `.env*`；
- `build/installer.nsh`：卸载时保留/删除用户数据的提示逻辑及静默参数；修正“是”分支标签为 `doneData`。

## 3. 实际安装测试

### 3.1 测试路径的完整性级别问题

当前 DSH 工作区和其中的安装包继承了 **Low Mandatory Level**。在 LOW 完整性会话里直接从工作区运行安装器，安装器无法写入 Medium 完整性的 `%LOCALAPPDATA%\Programs` 和 HKCU 注册表；NSIS 返回 0 但没有任何安装结果。这是测试夹具的完整性级别限制，不是最终用户正常从下载目录/桌面启动的场景。

将安装包复制到普通用户目录 `%LOCALAPPDATA%\Temp\ai-recruit-installer-staging`（Medium 完整性）后执行真实安装：

```powershell
AI-Recruit-Setup.exe /S /currentuser
```

安装耗时约 121 秒，退出码 0。安装结果：

- 安装目录：`C:\Users\Magnus\AppData\Local\Programs\AI Recruit`；
- `AI Recruit.exe`、`Uninstall AI Recruit.exe`、`locales`、`resources`、`app` 目录完整；
- 无 `app.asar`；有 `resources\app\desktop\main.mjs`、`resources\runtime\server\server.js`、`resources\app\node_modules\@embedded-postgres\...\initdb.exe`；
- Windows 卸载登记：`DisplayName=AI Recruit 1.0.0`、`DisplayVersion=1.0.0`、`EstimatedSize=856,778 KB`；
- 桌面快捷方式：`C:\Users\Magnus\Desktop\AI Recruit.lnk`；
- 开始菜单快捷方式：`C:\Users\Magnus\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\AI Recruit.lnk`。

最终安装器的安装后文件版本信息：ProductName=AI Recruit、ProductVersion=1.0.0.0、FileVersion=1.0.0。

## 4. 安装版启动与首次业务验证

### 4.1 普通启动（不传 `--no-sandbox`）

- 无额外参数启动最终安装版，33 秒内打开本地页面（Playwright Electron 进程级启动计时）；
- 日志：`desktop_boot_started` → 约 9.5 秒 `desktop_postgres_ready` → `desktop_postgres_started` → 9 个迁移 → Next.js ready → `desktop_booted`；
- 默认数据目录：`C:\Users\Magnus\AppData\Local\AI Recruit`；
- `status.version=1.0.0`，`status.dataRoot` 与默认目录一致；
- ACL 检查：`ok=true`、`user=laptop-0sln4qln\magnus`、`broadAccess=false`；
- `safeStorage.isEncryptionAvailable()=true`；
- 初始 API Key 未配置；
- 检查更新返回：`未配置更新源。请通过新的 AI-Recruit-Setup.exe 手动安装更新...`；
- 未登录时访问本地 `/api/auth/me` 返回 401。

后续热启动耗时约 3–11 秒，具体取决于页面和数据库状态。

### 4.2 业务结果

| 测试项 | 实际结果 |
|---|---|
| 本地注册 | 新账号 POST `/api/auth/register` 返回 201，角色 seeker；无邀请码/邮箱验证要求 |
| 打开账号页 | 桌面面板“桌面版：DeepSeek 与本地数据”可见 |
| 保存 DeepSeek API Key | 通过桌面 UI 输入并点击“加密保存并生效”；等待本地 Next 服务重启和页面重载；`apiKey.configured=true` |
| Key 加密存储 | `config\deepseek-api-key.bin` 为 66 字节密文，不含明文 API Key；日志不含 API Key |
| 简历上传 | DOCX 上传 POST `/api/job-seekers/resumes` 返回 201，保存成功，生成 resumeId |
| 真实 DeepSeek 诊断 | POST `/api/job-seekers/resume-deep-analysis` 返回 200；模型 `deepseek-flash`；`totalTokens=6406`；成功保存记录和遥测 |
| 本地计费模式 | `/api/account/commercial`：`billingMode=off`、`balance=40`；AI 用量接口返回状态 200，包含 `seeker_resume_diagnosis` 成功事件 |
| 备份 | 通过桌面 UI 点击“备份本地数据”；生成 JSON：格式 `ai-recruit-json-v1`、source `desktop`、31 张表、47 行、1 条简历；不含 API Key 和数据库密码 |
| 备份后修改 | 再上传一份不同文件名简历，简历数变为 2 |
| 恢复 | 通过桌面桥接调用并让真实对话框返回测试路径/确认“确认恢复”：`restore.ok=true`；恢复前安全备份存在且包含 2 条简历；恢复后简历回到 1 条、诊断历史保留 1 条、登录会话保留、API Key 仍配置 |
| 退出清理 | 关闭后 Next 端口和 PostgreSQL 端口分别拒绝 TCP 连接，无残留安装版子进程 |

真实 AI 输出只记录模型、Token、计费与持久化结果，不在本报告记录简历正文、API Key 或完整模型输出。

## 5. 重启持久化、单实例与安全验证

### 5.1 重启持久化

关闭后重新无额外参数启动：

- 启动约 3 秒；`apiKey.configured=true`；
- 同一登录邮箱/会话（`/api/auth/me` 200，邮箱与备份前一致）；
- 简历数 1、诊断历史包含前一阶段记录；
- 数据目录 ACL 继续为 `ok=true`。

### 5.2 单实例

- 在首实例运行期间启动第二个安装版进程（无 `--no-sandbox`、相同环境）：第二进程在限定时间内退出，退出码 0；
- 首实例页面仍可访问 `/api/auth/me` 并返回 200。

### 5.3 回环 token

- 页面内 `fetch('/api/health')`：200，`database=ok`（Electron 会话层自动注入本地 token）；
- Node 直接 `fetch('http://127.0.0.1:<port>/api/health')` 无 token：401；
- 错误 token：401；
- 无 token 访问 `/`：401；
- 从页面网络请求中捕获到的有效 token 再发 Node 请求 `/api/health`：200；日志不包含该 token 或其请求头名称。

### 5.4 LAN 隔离

- 非回环 IPv4 地址：`10.54.88.161`；
- Next 端口 `50986` 在 LAN 地址上：`ECONNREFUSED`；
- PostgreSQL 端口 `50983` 在 LAN 地址上：不可达（TCP 超时）；本机 `127.0.0.1:50983` 可建立 TCP 连接；
- 证明本地 Next 与 PostgreSQL 均只绑定回环，不暴露 LAN。

### 5.5 产物和日志密钥扫描

最终扫描结果（日志：`test-results/desktop-artifact-secret-scan.log`）：

- 扫描 `dist-desktop`、`desktop-runtime` 的全部文件 17,005 个；
- 另扫描 `test-results` 顶层 `.log/.json/.txt` 223 个；
- 扫描总字节 1,145,309,374；
- `.env*` 文件：0；
- 与当前真实 DeepSeek API Key 明文匹配：0；
- 跳过不可读文件：0。

## 6. 卸载保留数据、重装与清除 Key

卸载使用 Medium 完整性普通用户临时目录（卸载器会先把自身复制到 TEMP 再执行；如果 TEMP 是 LOW 级工作区，临时卸载器无法删除 Medium 目标）。

### 6.1 保留数据卸载

```powershell
Uninstall AI Recruit.exe /S /currentuser
```

- 退出码 0；安装目录被移除；
- 数据目录 `%LOCALAPPDATA%\AI Recruit` 保留；
- 加密 Key 文件保留；
- `backups` 中 `pre-migration-*.json`、`pre-restore-*.json` 保留。

### 6.2 重装后的数据保持

- 再次运行同一最终安装包（staged SHA-256 与最终安装包一致）`/S /currentuser`，退出码 0；
- 安装目录、注册登记、桌面/开始菜单快捷方式恢复；
- 应用启动后：API Key 仍为已配置、会话邮箱一致、简历 1 条、诊断历史 1 条；
- 说明保留数据卸载后重装可以继续使用，且 Key 由同一 Windows 用户的 DPAPI 解密。

### 6.3 通过界面清除 Key

- 在账号页点击“清除已保存的 API Key”，页面弹出 `confirm` 对话框并接受；
- 等待 Next 服务重新 ready 后页面刷新；
- `apiKey.configured=false`、`storageAvailable=true`；
- `config\deepseek-api-key.bin` 被删除；
- 登录会话仍有效，日志不含 API Key。

### 6.4 删除数据卸载

```powershell
Uninstall AI Recruit.exe /S /currentuser --delete-app-data
```

- 退出码 0；
- 安装目录和 `%LOCALAPPDATA%\AI Recruit` 数据目录均不存在；
- HKCU 卸载登记消失；
- 桌面与开始菜单快捷方式消失；
- 无残留 AI Recruit/initdb/pg_ctl/安装版 postgres 进程。

### 6.5 交互式卸载提示限制

`build/installer.nsh` 实现了交互式保留/删除对话框；本轮自动化验证覆盖了静默保留（默认）、静默 `--delete-app-data` 删除和上述完整安装/卸载流程，**没有自动点击验证交互式 MessageBox 的两个按钮**。该项应在最终发布前按使用说明人工走查一次。

## 7. 安装包测试的关键环境问题记录

1. **工作区 Low 完整性**：安装包和 Electron 可执行文件继承 Low Mandatory Level；从工作区运行安装器会静默无法写 Medium 用户目录、HKCU 和快捷方式。实际用户从 `%LOCALAPPDATA%\Temp`（普通用户目录）运行同一安装包即完整成功。
2. **NSIS 临时目录**：构建中间安装器和卸载器都把自身复制到 TEMP；临时目录的完整性和可写性会影响 NSIS 与卸载器。构建脚本使用 `.desktop-build-tmp`；卸载自动化使用 `%LOCALAPPDATA%\Temp`。这是本测试环境约束，不是应用代码运行要求。
3. **无法读取 Defender 状态**：`Get-MpComputerStatus`/`Get-MpThreatDetection` 被当前会话拒绝访问；未将“Windows Defender 未拦截”作为已验证结论。

## 8. 网页版回归（确定性）

测试数据库：独立的 `ai_recruit_test`（PostgreSQL 127.0.0.1:55432），未触碰桌面版数据目录。最终运行日志：`test-results/desktop-web-ci.log`。

| 套件 | 结果 |
|---|---|
| 单元测试 `pnpm test:unit` | 15/15 通过 |
| 真实 API 测试 `pnpm test:api` | 31/31 通过 |
| 浏览器 E2E `pnpm test:e2e` | 12/12 通过 |
| **合计** | **58/58 通过**，`WEB_CI_EXIT=0` |
| 类型检查 `pnpm typecheck` | 通过，`TYPECHECK_EXIT=0` |

证明桌面化修改（静态路由 matcher、桌面 token 条件、Cookie secure 配置、账号页桌面面板、本地模式提示）没有破坏网页版既有确定性行为。

## 9. 网页版真实 AI 回归

### 9.1 过程记录

首次全量运行 `pnpm test:live-ai`（日志 `test-results/desktop-web-live-ai.log`）通过 3/4：

- 真实内测彩排（5 个邀请账号注册、上传、真实 AI 诊断、扣点、反馈、管理员可见）：通过；各账号 Token 约 6,417–6,652；
- 编辑岗位 JD 后生成新分析版本、保留旧版本、正确扣点：通过；
- 真实 DeepSeek 简历诊断：通过（`totalTokens=6675`）；
- `end-to-end-observability.test.ts` 在 `/interviews/<id>/summary` 返回 502。服务日志显示 `feature=interview_summary` 两次尝试均 `INVALID_OUTPUT`，校验信息为“模拟面试结果不符合约定结构：practicePlan 的数量必须在 1 到 5 之间”。请求已成功到达路由，认证和代理正常。

单独复测该文件（日志 `test-results/desktop-web-live-ai-retry1.log`）时在更早的岗位 JD 分析步骤返回 502，服务日志显示 `feature=jd_analysis` 两次尝试 `INVALID_OUTPUT`。两次失败均来自 DeepSeek 返回结构不符合既有 JSON 契约，而非桌面化改动引入的鉴权、代理或路由错误。

### 9.2 最终全量复跑

最终执行一次完整的 `pnpm test:live-ai`（日志 `test-results/desktop-web-live-ai-final.log`），结果：

- **4/4 通过，退出码 0**，总耗时约 242 秒。
- 真实内测彩排：5 个邀请账号诊断 Token 分别为 6,516、6,577、6,890、6,518、6,520，均完成注册、上传、诊断、扣点、反馈且管理员可见。
- 九类真实 AI 功能全链路和遥测：通过；招聘方 Token 24,396、求职者 Token 34,423，招聘方剩余点数 29、求职者剩余点数 24。
- 编辑岗位 JD 后生成新版本、保留旧版本并正确扣点：通过。
- 真实 DeepSeek 简历诊断：通过，`model=deepseek-flash`、`totalTokens=6630`，历史持久化与单条删除通过。

结论：网页版真实 AI 回归最终全绿；早先的 `INVALID_OUTPUT` 是上游模型结构化输出波动。桌面化没有修改核心招聘规则、评分公式、AI 提示词或 JSON 校验契约。上线运行仍应保留重试、告警和对上游模型输出漂移的监控。

## 10. 交付文件与证据

- 安装包：`dist-desktop\AI-Recruit-Setup.exe`（240,224,384 字节，SHA-256 见第 1 节）
- 用户说明：`docs\desktop-user-guide.md`
- 本报告：`docs\desktop-test-report.md`
- 根目录 README 已增加桌面版入口
- 证据日志/结果：
  - `test-results\desktop-dist-final-2.log`（最终构建）
  - `test-results\desktop-install-final-1.log`（安装）
  - `test-results\desktop-installed-launch-final-normal.log`（普通启动）
  - `test-results\desktop-installed-phase1-results.json` / `phase1.log`
  - `test-results\desktop-installed-phase2-results.json` / `phase2.log`
  - `test-results\desktop-installed-phase3-results.json` / `phase3.log`
  - `test-results\desktop-install-keep-reinstall.log`（保留数据卸载/重装）
  - `test-results\desktop-uninstall-final-delete.log`（删除数据卸载）
  - `test-results\desktop-artifact-secret-scan.log`（密钥/环境文件扫描）
  - `test-results\desktop-web-ci.log`（网页版确定性回归）
  - `test-results\desktop-web-live-ai.log`、`desktop-web-live-ai-retry1.log`、`desktop-web-live-ai-final.log`（网页版真实 AI 过程与最终结果）
  - `test-results\desktop-probe-asar-pg.log`、`desktop-initdb-*.log`（ASAR/initdb 根因证据）

本次测试结束后已卸载应用并删除测试用的默认数据目录和临时安装副本；最终安装包保留在 `dist-desktop`，可直接用于下一轮人工验收。
