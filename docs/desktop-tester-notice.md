# AI Recruit Windows 桌面版内测注意事项

**版本：1.0.0（Windows x64）**  
**安装包：AI-Recruit-Setup.exe**  
**请先阅读完本文再安装和测试。**

## 一、这个版本是什么

这是 AI Recruit 的 **Windows 本地桌面版**，不是公网网站，也不是云服务。

- 应用和数据库都运行在你自己的电脑上，数据保存在本机，不会同步给其他测试者。
- 本地服务只访问 `127.0.0.1`，不会自动开放到局域网或公网。
- 每位测试者使用自己的本地账号和自己的 DeepSeek API Key，账号、简历、数据库互不相通。
- 首版为本地内测版：不提供在线支付、不自动创建管理员、不发送邮件验证。

## 二、系统要求

- **支持范围**：Windows 10 x64、Windows 11 x64。
- **本次实际验证环境**：Windows 10 x64（版本 19045）。
- **不支持**：Windows 32 位、Windows 7/8、macOS、Linux。
- Windows 11 ARM64 **未验证**，请勿作为正式测试环境。

## 三、安装步骤

1. 把 `AI-Recruit-Setup.exe` 保存到本机的普通目录，例如“下载”或桌面。
   - 不要从网络共享、U 盘只读目录或其他受限目录直接运行。
   - 不要使用“以管理员身份运行”，本安装包按当前 Windows 用户安装。
2. 双击安装包。Windows 可能显示“Windows 已保护你的电脑”或“未知发布者”。
   - 这是因为当前安装包**尚未代码签名**，不是安装包损坏。
   - 确认文件来源可信后，点击 **“更多信息” → “仍要运行”**。
   - 如果无法确认来源，请先联系发给你安装包的人核对文件。
3. 按向导完成安装。默认安装到：
   `%LOCALAPPDATA%\Programs\AI Recruit`
   安装器会创建桌面和开始菜单快捷方式。
4. 从桌面或开始菜单启动 **AI Recruit**。
   - 首次启动需要初始化本机 PostgreSQL 数据库并执行迁移，通常需要数十秒；请耐心等待，不要关闭启动窗口。
   - 后续启动会明显更快。

### 如果安装时出现 NSIS 临时目录错误

如果出现：

> Error writing temporary file. Make sure your temp folder is valid.

说明当前会话的临时目录不可写或安装器从受限目录运行。请关闭错误窗口，在普通 PowerShell 中执行下面的备用方法。把 `$src` 改成你实际保存安装包的位置：

```powershell
$src = "$env:USERPROFILE\Downloads\AI-Recruit-Setup.exe"
$stage = Join-Path $env:LOCALAPPDATA 'Temp\ai-recruit-setup'
$tmp = Join-Path $stage 'tmp'

New-Item -ItemType Directory -Force -Path $stage, $tmp | Out-Null
Copy-Item -LiteralPath $src -Destination $stage -Force
Unblock-File -LiteralPath (Join-Path $stage 'AI-Recruit-Setup.exe') -ErrorAction SilentlyContinue

$env:TEMP = $tmp
$env:TMP = $tmp

Start-Process -FilePath (Join-Path $stage 'AI-Recruit-Setup.exe') `
  -WorkingDirectory $stage -Wait
```

备用方法会先把安装包复制到当前用户的临时目录，再用独立可写临时目录启动安装器。若仍出现 SmartScreen，按上面的“更多信息 → 仍要运行”操作即可。

## 四、注册与 DeepSeek API Key

### 4.1 注册

- 打开应用后注册一个本地账号即可。
- 注册页虽然会显示“邀请码（邀请制内测必填）”字段，但**桌面版本地模式不需要邀请码，直接留空**。
- 本地模式不强制邮箱验证；首版没有 SMTP 邮件配置，请不要依赖“忘记密码”邮件找回，自行保存好测试账号密码。
- 每个测试者请使用自己的邮箱格式地址和密码，不要共用账号。

### 4.2 配置自己的 API Key

1. 登录后进入“账号与资料”。
2. 找到“桌面版：DeepSeek 与本地数据”面板。
3. 输入**你自己的 DeepSeek API Key**，点击“加密保存并生效”。
4. 本地服务会短暂重启并刷新页面，面板显示“AI 已配置”后即可使用真实 AI 功能。

重要说明：

- **不要使用或传播他人的 API Key**，也不要让别人替你配置 Key。
- AI 调用费用由你自己的 DeepSeek 账户承担；本地模式不扣减演示点数。
- API Key 会用 Windows 安全存储加密保存在本机，不会写入日志、备份或安装包。
- 如果上传或测试时使用真实简历，请自行评估隐私并妥善保管本机数据。

## 五、建议测试内容

1. 使用自己的 API Key，完成一次简历上传和真实 AI 简历诊断。
2. 浏览“账号与资料”“AI 用量与费用”等页面，确认显示正常。
3. 创建一次“备份本地数据”，再修改数据并尝试“从备份恢复”。
4. 退出应用后重新启动，确认账号、简历、AI 结果和 Key 仍然存在。
5. 尝试“清除已保存的 API Key”，确认 AI 配置状态变为未配置。
6. （可选）卸载后选择“保留用户数据”，再重新安装，检查数据是否保留。

## 六、数据、备份与卸载

### 数据位置

`%LOCALAPPDATA%\AI Recruit`

其中包括本地数据库、配置、日志和备份。

### 备份和恢复

- 在“账号与资料”页面点击“备份本地数据”，选择一个安全位置保存 `.json` 文件。
- 备份包含账号、简历解析文本、AI 结果等个人数据，**不加密**，请勿发给无关人员。
- 备份**不包含 API Key**；迁移到另一台电脑后需要重新输入 Key。
- 点击“从备份恢复”会替换当前本地数据，恢复前系统会自动生成一个安全备份。

### 卸载

- 打开 Windows“设置 → 应用 → 已安装的应用”，找到 **AI Recruit** 选择卸载。
- 卸载时会询问是否保留用户数据：
  - **保留**：移除程序，但保留本地数据库和 Key，重新安装后可继续使用。
  - **删除**：删除本机全部 AI Recruit 用户数据，无法恢复。
- 如果你手动保存到其他位置的备份，卸载不会删除。

## 七、已知限制

- 安装包**未签名**，Windows SmartScreen 可能提示未知发布者。
- 自动更新**未启用**，新版安装包需要手动运行覆盖安装。
- 默认不创建管理员账号，`/ops` 运营后台不是普通测试者的可用功能。
- 没有 SMTP 邮件服务，本地模式不发送验证邮件，也不适合依赖邮件找回密码。
- 数据不会自动同步到其他电脑；换电脑请使用备份/恢复。
- 当前主要按 Windows 10 x64 验证，Windows 11 x64 尚未实机验证。
- 内测过程中请勿把本机服务地址转发给其他人，也不要尝试将本地服务暴露到公网或局域网。

## 八、问题反馈格式

遇到问题时，请反馈：

1. Windows 版本（例如 Windows 10 19045 x64）；
2. AI Recruit 版本（应用内显示 1.0.0）；
3. 操作步骤、期望结果和实际结果；
4. 截图（请遮挡 API Key、密码和真实简历个人敏感信息）；
5. 如果是启动或备份/恢复问题，可附上日志：
   `%LOCALAPPDATA%\AI Recruit\logs\desktop.log`

**请不要在群聊或邮件中发送完整的 API Key、登录密码或未脱敏的简历。**

## 九、测试结束

如果这台电脑不再用于测试，请在卸载时选择**删除用户数据**；如有需要保留的账号或简历，请先把备份文件保存到安全位置。

感谢参与 AI Recruit 桌面版内测。
