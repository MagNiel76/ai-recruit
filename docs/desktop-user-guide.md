# AI Recruit Windows 桌面版使用说明

适用版本：**AI Recruit 1.0.0（Windows x64）**  
安装包：[AI-Recruit-Setup.exe](../dist-desktop/AI-Recruit-Setup.exe)  
开发者测试报告：[桌面版完整测试报告](desktop-test-report.md)

> 桌面版是本地单机应用：Next.js 服务只监听 `127.0.0.1`，业务数据和账号保存在本机 embedded PostgreSQL 中，不会自动暴露到局域网或公网。网页版仍然保留，两者各自使用独立的启动与数据方式。

## 1. 运行环境与安装

### 1.1 支持环境

- Windows 10 x64 或 Windows 11 x64。
- 本次实际验证环境为 Windows 10 x64（版本 19045）。
- 建议预留至少 2 GB 可用磁盘空间。1.0.0 安装包约 229 MiB，安装后注册的程序占用约 837 MiB（包含 Electron、本地 PostgreSQL、Next.js 运行资源和主进程依赖）。
- 不需要预先安装 Node.js、PostgreSQL 或 Docker。

### 1.2 安装包校验

在安装前，建议确认文件名和 SHA-256：

```powershell
Get-FileHash .\AI-Recruit-Setup.exe -Algorithm SHA256
```

1.0.0 安装包信息：

- 文件名：`AI-Recruit-Setup.exe`
- 大小：240,224,384 字节（约 229.1 MiB）
- SHA-256：`ACB0E56166735A2A71181237D412D00D9EB0B4AA5F4B6944175E0131B0E07076`
- 数字签名：**未签名**。Windows 可能显示“未知发布者”或 SmartScreen 提示。请只在确认安装包来源和哈希可信后运行，不要绕过来源不明的安全警告。

### 1.3 安装步骤

1. 双击 `AI-Recruit-Setup.exe`。
2. 按向导为当前 Windows 用户安装，不需要管理员权限。安装目录固定为：
   `%LOCALAPPDATA%\Programs\AI Recruit`
3. 安装完成后会创建桌面快捷方式和开始菜单快捷方式。
4. 启动应用。首次启动需要在本机初始化 PostgreSQL 数据目录并应用迁移，通常需要数十秒；后续启动会明显更快。首次启动期间显示启动画面属正常现象。

安装器把应用登记为“AI Recruit 1.0.0”，不会在后台注册 Windows 服务，也不会把数据库端口暴露到外网。

### 1.4 本地模式说明

桌面版默认采用以下设置：

- 本地注册不需要邮箱验证，不需要内部邀请码。
- `BILLING_MODE=off`：DeepSeek API 调用费用由你自己的 DeepSeek 账户承担；本地赠送的 40 点等点数仅作本地展示，不会因为 AI 调用被扣除。
- 仍会记录 AI 调用的 Token、模型、估算费用和预算用量，便于查看与排查。
- 不会自动创建管理员账号；原有 `/ops`、审计和 MFA 能力仍保留，但管理员需要按系统原有方式单独授权和启用 MFA。
- 首版不提供 SMTP 配置界面；本地注册不发送验证邮件。

## 2. 配置 DeepSeek API Key

### 2.1 保存 Key

1. 在本机创建或登录账号。
2. 打开左侧导航中的“账号与资料”，或从应用菜单选择“AI Recruit → 账号与本地数据设置”。
3. 找到“桌面版：DeepSeek 与本地数据”面板。
4. 在“输入新的 API Key”中粘贴 DeepSeek API Key，点击“加密保存并生效”。
5. 本地服务会短暂重启，页面会自动刷新。面板显示“AI 已配置”后即可使用真实的简历诊断、简历优化、岗位匹配和模拟面试等 AI 功能。

API Key 由 Electron `safeStorage`（Windows 上为 DPAPI，绑定当前 Windows 用户）加密后写入：

`%LOCALAPPDATA%\AI Recruit\config\deepseek-api-key.bin`

磁盘上保存的是密文，不保存明文 Key。API Key **不会**写入数据库备份、安装包或桌面日志。把安装包发给其他人不会带上你的 Key。

### 2.2 费用与预算

- 你的 DeepSeek 账户承担所有真实 API 调用费用。
- AI Recruit 不代付、不转售 Key。
- 本地会继续记录 Token、估算费用和预算保护，用于统计和防止异常消耗；本地模式不会扣减你的本地演示点数。
- 如遇 DeepSeek 余额不足、Key 失效或网络不可用，AI 功能会失败并显示错误；本地数据库和账号功能不受影响。

### 2.3 清除 Key

在同一个面板点击“清除已保存的 API Key”，确认后：

- 磁盘上的加密 Key 文件会被删除；
- 本地服务重启；
- AI 功能停止，直到你重新配置有效的 Key；
- 账号、简历、备份和本地登录会话不受影响。

## 3. 本地数据、备份、恢复与迁移

### 3.1 数据位置

默认数据目录为 `%LOCALAPPDATA%\AI Recruit`，包含：

- `data\postgres`：本地 PostgreSQL 数据目录（账号、简历及解析文本、AI 结果、用量和审计数据等）。
- `config\desktop.json`：本机随机生成的数据库凭据和 MFA 加密材料。
- `config\deepseek-api-key.bin`：已加密的 API Key；未配置时不存在。
- `backups\`：预迁移备份和恢复前安全备份。
- `logs\desktop.log`：本地服务日志。

该目录是当前 Windows 用户的数据目录，不要复制给其他用户或公开。除 API Key 外，数据库和备份文件并不做额外加密；请为 Windows 账号设置强密码并考虑启用磁盘加密。

### 3.2 备份本地数据

1. 打开“账号与资料”页面，在“桌面版：DeepSeek 与本地数据”面板点击“备份本地数据”。
2. 选择保存位置，文件扩展名为 `.json`。
3. 面板提示“备份完成：X 张表，Y 行”即成功。

备份文件格式为 `ai-recruit-json-v1`，包含当前本地数据库的表数据：账号、简历及解析文本、AI 结果、用量/计费记录、审计记录等。**不包含**：

- DeepSeek API Key；
- `desktop.json` 中的数据库密码、MFA 加密材料；
- Chromium 登录 Cookie 文件本身。

备份是 JSON 文本，包含个人简历和账号数据，请按敏感文件保管。备份文件不是完成聊天记录那样的加密归档。

### 3.3 恢复备份

1. 在同一个面板点击“从备份恢复”。
2. 选择之前保存的 `.json` 备份文件并确认。
3. 系统会先把当前数据库导出为安全备份，路径形如：
   `%LOCALAPPDATA%\AI Recruit\backups\pre-restore-<时间>.json`
4. 系统在临时数据库中执行迁移并导入备份，成功后切换本地数据库、重启本地服务并刷新页面。

恢复会替换当前本地数据。备份之后新增或修改的数据会丢失，但恢复前的安全备份可以用于找回；请先确认安全备份位置。恢复不会替换或清除本机 API Key，因此在同一台电脑上恢复后无需重新输入 Key。登录会话如果包含在备份中且浏览器 Cookie 仍有效，通常可以继续使用；换电脑恢复后需要重新登录。

备份包含当前版本不存在的表、格式校验失败或导入失败时，系统会报错并回退到原数据库。建议使用相同版本或更新的 AI Recruit 创建的备份。

### 3.4 迁移到另一台电脑

1. 在旧电脑上“备份本地数据”，把 `.json` 文件安全复制到新电脑。
2. 在新电脑安装同一版本或更新版本的 AI Recruit。
3. 注册/登录相同账号或按恢复后的账号登录，在面板中选择“从备份恢复”。
4. 重新输入 DeepSeek API Key；Key 不会随备份迁移。

也可以把整个 `%LOCALAPPDATA%\AI Recruit` 目录随同 Windows 用户配置文件迁移，但这会包含本机数据库凭据和 Chromium 会话，风险更高；一般用户优先使用 JSON 备份恢复。

### 3.5 自动备份

- 每次启动时如果有待应用数据库迁移，会先写入 `backups\pre-migration-<时间>.json`。
- 每次恢复前会写入 `backups\pre-restore-<时间>.json`。
- 这些备份位于数据目录内；卸载时如果选择删除数据，它们也会被删除。需要长期保留的备份请另存到数据目录之外。

## 4. 卸载与数据保留

### 4.1 交互式卸载

1. 打开 Windows“设置 → 应用 → 已安装的应用”，找到“AI Recruit”，选择卸载。
2. 卸载程序会询问是否保留 AI Recruit 的用户数据：
   - 选择“是”：只移除程序、快捷方式和安装登记，保留本地数据库、简历、账号、加密 API Key、备份和日志；以后重新安装即可继续使用。
   - 选择“否”：删除 `%LOCALAPPDATA%\AI Recruit` 下的全部用户数据，且无法恢复。
3. 你另外保存到其他位置的 JSON 备份不会被卸载程序删除。

### 4.2 静默卸载

卸载程序路径：

`%LOCALAPPDATA%\Programs\AI Recruit\Uninstall AI Recruit.exe`

- 保留数据：
  ```powershell
  & "$env:LOCALAPPDATA\Programs\AI Recruit\Uninstall AI Recruit.exe" /currentuser /S
  ```
  静默模式默认保留用户数据。
- 删除数据：
  ```powershell
  & "$env:LOCALAPPDATA\Programs\AI Recruit\Uninstall AI Recruit.exe" /currentuser /S --delete-app-data
  ```
  `--delete-app-data` 会删除应用数据目录。交互式卸载中的“保留/删除”选择已在安装包中实现；开发者测试报告说明了自动化覆盖的路径和未自动化验证的界面部分。

### 4.3 卸载后会留下什么

- 保留数据时：安装目录、快捷方式和 Windows 安装登记被移除；`%LOCALAPPDATA%\AI Recruit` 保留。
- 删除数据时：上述内容以及数据目录全部移除；`%LOCALAPPDATA%\Programs\AI Recruit` 也被移除。
- 你手动另存到桌面、文档或移动盘的备份不会被删除。

## 5. 更新

当前 1.0.0 首版是**未签名安装包**，自动更新未启用、没有配置更新服务器。应用菜单中的“检查更新”会提示通过新的 `AI-Recruit-Setup.exe` 手动安装更新。

升级方法：退出正在运行的 AI Recruit，运行新版本安装包并按向导覆盖安装即可；安装程序会先调用旧版本的卸载流程，但不会删除 `%LOCALAPPDATA%\AI Recruit` 中的用户数据。更新前仍建议先备份。

如果以后由管理员配置了 `AI_RECRUIT_UPDATE_URL` 并重新构建，才会启用可选的更新源检查；首版默认不依赖任何远程更新地址。

## 6. 安全与隐私说明

- 网页界面和 API 只绑定本机回环地址 `127.0.0.1`，端口在每次启动时随机选择。
- 本地服务为每次启动生成随机的本地访问 token；没有 token 或 token 错误的 HTTP 请求返回 401。页面内请求由 Electron 会话层自动携带 token，不依赖公网登录。
- PostgreSQL 只监听本机回环地址，使用本机随机生成的数据库密码。
- 应用层已启用 Electron 的上下文隔离；预加载脚本只暴露窄范围 IPC。渲染进程不直接访问 Node.js。
- 正式发行前应使用可信代码签名证书签名安装包；当前 1.0.0 未签名，Windows 可能出现 SmartScreen 提示。
- 卸载时如果选择了保留数据，加密 API Key 也会保留（只有同一 Windows 用户可以解密）。转让电脑前应选择删除数据，并手动处理外部备份。

## 7. 常见问题

### 首次启动很久

首次启动要初始化本地 PostgreSQL 并执行 9 个迁移，磁盘较慢或安全软件扫描时可能需要更久。可查看 `%LOCALAPPDATA%\AI Recruit\logs\desktop.log`；如果长时间停在启动画面，请先确认安装包来自本版本、系统盘有足够空间，并把日志提供给支持人员。

### 提示“AI 未配置”或 AI 调用失败

在“账号与本地数据设置”中确认 Key 已保存且状态为“AI 已配置”。如果 Key 失效、DeepSeek 余额不足或网络不可用，AI 调用会失败；账号、简历、备份和本地数据功能仍可用。

### 恢复后需要登录吗

同一台电脑、浏览器配置未变且备份包含当前会话时通常不需要；换电脑或清除过 Chromium 数据后需要使用备份中的账号重新登录。

### 如何构建开发者版本

开发者依赖 Node.js 和 pnpm。项目根目录执行：

```powershell
pnpm install
pnpm desktop:prepare    # 生成 Next standalone 桌面运行资源
pnpm desktop:run        # 开发模式启动 Electron
pnpm desktop:dist       # 生成 dist-desktop\AI-Recruit-Setup.exe
```

构建说明：

- 构建脚本会在项目内 `.desktop-build-tmp` 目录设置 `TEMP/TMP`，并给 electron-builder 的 NSIS 子进程补齐必要环境变量；这是为兼容受限构建会话。
- `embedded-postgres` 的原生 `initdb.exe`/`pg_ctl.exe`/`postgres.exe` 必须通过真实文件路径启动，所以 `electron-builder.yml` 关闭了 ASAR（`asar: false`）。ASAR 不是 Electron 安全边界，应用仍保留沙箱、上下文隔离和窄 IPC。
- 构建机访问 GitHub 较慢时可设置 `ELECTRON_BUILDER_BINARIES_MIRROR` 指向可达的 electron-builder 工具镜像。
- `.env.local` 只用于开发者本地运行和测试；`pnpm desktop:prepare` 不会把任何 `.env*` 文件复制进桌面运行资源，安装包中也不包含 API Key。

本项目其余网页版部署、数据备份命令与阶段报告见根目录 [README](../README.md) 和 `docs/` 文档。桌面版不是“已上线生产服务”，不提供公网托管或在线支付。
