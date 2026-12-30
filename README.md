# AI Recruit

AI Recruit 是一个面向求职者和招聘方的全栈 AI 求职与招聘辅助平台：使用真实 PostgreSQL 保存账号与业务数据，使用 DeepSeek 服务端 API 完成简历深度分析、JD 分析、简历优化、人岗匹配和模拟面试，并提供浏览器可操作的完整工作台。

项目已不是静态原型或模拟数据看板。首页中的主视觉卡片是产品示意，不读取账号数据；登录后的工作台、列表、统计、AI 结果和文件下载均来自当前账号的真实数据。

> 当前版本已完成第五阶段 **P0 37/37**，并推进第六阶段 **完整内测准备**：PostgreSQL 共享限流、管理员 TOTP MFA、数据导出与注销去标识化留存、订单取消/支付失败/部分退款/冲正、AI 价格版本管理、第一方漏斗事件、移动端触控与键盘无障碍、AI JSON 输出解析与重试约束、云数据库 SSL、生产配置/监控/备份恢复脚本。确定性回归覆盖单元、真实 API 与桌面/手机浏览器；真实 DeepSeek 回归覆盖招聘方与求职者全链路。当前仍只适合**本地受控演示与测试账号彩排，不是已上线生产服务**：尚未招募外部真实用户，尚未接入在线支付；真实 SMTP、域名/HTTPS、受管 PostgreSQL 与法律主体仍需负责人配置，且实际生产配置检查尚未通过。完整说明见[第六阶段开发与验收报告](docs/stage6-development-report.md)、[公网部署手册](docs/stage6-public-deployment.md)与[内测运营手册](docs/stage6-beta-operations.md)。正式处理真实候选人简历前，请阅读[安全边界与尚未完成项](#安全边界与尚未完成项)。

## Windows 桌面版（1.0.0，本机运行）

除原有网页版外，项目现已生成独立的 Windows x64 桌面安装包：[AI-Recruit-Setup.exe](dist-desktop/AI-Recruit-Setup.exe)。安装包大小 240,224,384 字节（约 229.1 MiB），SHA-256 为 `ACB0E56166735A2A71181237D412D00D9EB0B4AA5F4B6944175E0131B0E07076`，当前**未签名**。

桌面版采用 Electron + Next standalone + 本机 embedded PostgreSQL，本地服务仅监听 `127.0.0.1`；首次启动会自动初始化独立数据库并应用迁移。DeepSeek API Key 在“账号与资料”的桌面面板中通过 Windows 安全存储加密，不写入日志、备份或安装包；API 费用由用户自己的 DeepSeek 账户承担，本地模式不扣减演示点数。桌面版不会替代或修改网页版的启动方式。

- 安装、DeepSeek Key 配置、备份/恢复/迁移与卸载：[Windows 桌面版使用说明](docs/desktop-user-guide.md)
- 构建、真实安装/卸载、持久化、真实 AI、安全隔离与网页回归证据：[桌面版完整测试报告](docs/desktop-test-report.md)

当前桌面版默认本地模式（`BILLING_MODE=off`、不强制邮箱验证或邀请码、不自动创建管理员），自动更新未配置，需通过新版安装包手动更新。桌面版同样是本地受控版本，不代表已经上线公网生产服务。

## 界面预览

### 首页、登录与工作台

桌面端首页：

![AI Recruit 桌面端首页](docs/previews/desktop-home.png)

登录页：

![AI Recruit 登录页](docs/previews/login.png)

招聘方真实数据工作台：

![AI Recruit 招聘方工作台](docs/previews/recruiters-dashboard.png)

求职者真实数据工作台：

![AI Recruit 求职者工作台](docs/previews/job-seekers-dashboard.png)

### 招聘方 AI 与候选人管理

AI 简历深度分析（由 DeepSeek 真实分析并保存，带原文证据）：

![AI Recruit 简历深度分析](docs/previews/recruiters-resume-parser-ai.png)

候选人列表、搜索、收藏与阶段管理：

![AI Recruit 候选人管理](docs/previews/recruiters-candidates.png)

候选人详情与规则解析档案：

![AI Recruit 候选人详情](docs/previews/recruiters-candidate-detail.png)

JD 结构化画像：

![AI Recruit JD 结构化画像](docs/previews/recruiters-jd-analysis.png)

JD 风险与不合理要求提示：

![AI Recruit JD 风险提示](docs/previews/recruiters-jd-issues.png)

人岗匹配展示（固定权重、规则版本与逐条证据）：

![AI Recruit 招聘方人岗匹配](docs/previews/recruiters-matching.png)

### 求职者 AI

简历中心：

![AI Recruit 求职者简历中心](docs/previews/job-seeker-resume.png)

简历优化前后对比：

![AI Recruit 简历优化](docs/previews/job-seeker-resume-optimizer.png)

目标岗位匹配：

![AI Recruit 求职者岗位匹配](docs/previews/job-seeker-matching.png)

匹配短板、核实建议与提升建议：

![AI Recruit 匹配短板与提升建议](docs/previews/job-seeker-matching-guidance.png)

模拟面试综合总结：

![AI Recruit 模拟面试总结](docs/previews/job-seeker-interview.png)

### 平板端

平板端求职者匹配短板与提升建议（768×1024 视口）：

![AI Recruit 平板端匹配提升建议](docs/previews/tablet-job-seeker-matching.png)

平板端招聘方结构化岗位画像（768×1024 视口）：

![AI Recruit 平板端岗位画像](docs/previews/tablet-recruiters-jobs.png)

### 手机端

手机端招聘方岗位画像（390px 视口）：

![AI Recruit 手机端岗位画像](docs/previews/mobile-recruiters-jobs.png)

手机端匹配短板与提升建议（390px 视口）：

![AI Recruit 手机端匹配提升建议](docs/previews/mobile-job-seeker-matching.png)

手机端求职者模拟面试总结（390px 视口）：

![AI Recruit 手机端模拟面试总结](docs/previews/mobile-job-seeker-interview.png)

手机端首页：

![AI Recruit 手机端首页](docs/previews/mobile-home.png)

<details>
<summary>更多已验收截图</summary>

上传解析后的候选人档案：

![AI Recruit 简历解析](docs/previews/recruiters-resume-parser.png)

候选人 AI 深度分析结果：

![AI Recruit 候选人 AI 分析](docs/previews/recruiters-candidate-ai.png)

求职者简历解析详情：

![AI Recruit 简历解析详情](docs/previews/job-seeker-resume-detail.png)

</details>

前两轮截图位于 `docs/previews/`，由无头 Chrome 对本地真实运行的页面截取。截图中的账号、公司、简历与岗位均为验收时使用的虚构资料，验收后已清理，不是系统预置数据。

### 第三阶段：账号安全与历史记录

第三阶段新增 19 张截图，位于 `docs/stage3-previews/`，完整索引与实测结果见[第三阶段开发与验收报告](docs/stage3-development-report.md)。

求职者账号与资料页：

![AI Recruit 第三阶段账号与资料页](docs/stage3-previews/stage3-desktop-seeker-account.png)

同一份简历的多次优化历史：

![AI Recruit 优化历史](docs/stage3-previews/stage3-desktop-seeker-optimizer-history.png)

招聘方候选人 AI 深析历史：

![AI Recruit 候选人 AI 深析历史](docs/stage3-previews/stage3-desktop-recruiter-candidate-history.png)

招聘方 JD 历史版本：

![AI Recruit JD 历史版本](docs/stage3-previews/stage3-desktop-recruiter-jd-history.png)

手机端候选人历史：

![AI Recruit 手机端候选人历史](docs/stage3-previews/stage3-mobile-recruiter-candidate.png)

### 第四阶段：MVP 体验与信任基础设施

第四阶段新增 7 张截图，位于 `docs/stage4-previews/`，完整说明见[第四阶段开发与验收报告](docs/stage4-development-report.md)。

招聘方新用户流程清单：

![AI Recruit 招聘方流程清单](docs/stage4-previews/stage4-recruiter-onboarding.png)

求职者 AI 简历诊断入口：

![AI Recruit 求职者 AI 简历诊断](docs/stage4-previews/stage4-seeker-ai-diagnosis.png)

账号页的邮箱验证与隐私/AI 授权面板：

![AI Recruit 账号信任面板](docs/stage4-previews/stage4-account-trust.png)

注册时的协议、隐私与 AI 授权勾选：

![AI Recruit 注册授权勾选](docs/stage4-previews/stage4-register-consent.png)

手机端工作台导航：

![AI Recruit 手机端工作台导航](docs/stage4-previews/stage4-mobile-navigation.png)

AI 用量与费用页（空数据状态）：

![AI Recruit AI 用量页](docs/stage4-previews/stage4-ai-usage-empty.png)

法律文本页（内测草案与运营方待补充提示）：

![AI Recruit 隐私政策](docs/stage4-previews/stage4-legal-privacy.png)

### 第五阶段：商业化与内测基础设施

第五阶段新增或更新了套餐与额度页面、运营后台、反馈入口、邀请码和生产安全基础。完整功能边界、真实测试证据与未完成项见[第五阶段开发与验收报告](docs/stage5-development-report.md)，部署配置见[生产部署与内测运行手册](docs/stage5-deployment-runbook.md)。

主要新增入口：

- `/account/plan`：当前套餐、可用 AI 点数、功能点数说明与最近流水。
- `/ops`：仅管理员成员可访问，包含用户搜索、人工点数调整、反馈处理、邀请码、成本/毛利与审计概览。
- `/feedback`：站内内测反馈，不自动附带简历、JD 或面试回答原文。
- `/api/health`：数据库健康检查；不暴露密钥。

## 已实现功能

### 账号与双端工作台

- 求职者（seeker）与招聘方（recruiter）账号注册、登录、退出与登录状态回读。
- 注册时选择身份；招聘方必须填写公司/团队；双端首页按角色隔离并自动进入对应工作台。注册必须勾选同意当前版本的用户协议、隐私政策和 AI 数据处理授权，并记录同意版本与时间。
- 桌面端固定侧栏、手机端抽屉导航；用户弹层展示真实姓名、邮箱、职位或公司，并提供“账号与资料”和退出登录。
- 登录后的招聘方/求职者首页展示当前账号的真实统计、近期候选人、岗位、匹配、简历与面试记录，并提供按真实数据计算完成状态的新手流程清单和动态“下一步”主按钮。
- `/account` 账号与资料页：只读邮箱；修改姓名、公司/团队、职位或求职方向；修改登录密码；发送邮箱验证邮件；查看/补同意协议与 AI 授权；撤回 AI 数据处理授权；永久注销账号。邮箱修改、企业域名验证、MFA 和账号数据导出尚未实现。
- 邮箱验证令牌与密码重置令牌均为一次性随机令牌，数据库只保存 SHA-256 哈希，过期/撤销/使用状态受保护；重置密码会撤销该账号全部会话。注册/找回页面明确说明邮件服务未配置的情况，不伪造已发送。
- 修改密码保留当前设备会话并撤销其他设备会话；注销账号要求当前密码、风险勾选和原生二次确认，成功后清除 Cookie 并级联删除当前账号的全部业务数据。
- 注册支持邀请制内测：邀请码仅保存 SHA-256，可绑定邮箱、设置有效期并一次性消费；生产默认要求邀请码，开发默认不要求（`BETA_INVITE_REQUIRED` 未显式设置时）。
- 用户菜单新增“套餐与额度”和“意见反馈”；工作台可查看当前套餐、点数余额、功能点数与最近流水。

### 商业化与 AI 点数（第五阶段）

- 默认内测体验套餐 `beta_trial` 每月赠送 40 点（可配置，不代表正式售价）；点数按到期时间优先的 FIFO 扣减，余额不能为负。
- 10 类 AI 功能全部接入套餐权限、点数预占、结算与失败释放：无权限、无点数或预算超限时不调用 DeepSeek。
- 一次用户操作最多结算一次；内部安全重试成功后也只扣一次；上游失败、输出校验失败、超时、取消或结果未保存时不扣用户点数。
- 采用 `BILLING_MODE=off|shadow|enforce` 灰度：off 不扣费，shadow 只观察不扣不阻断，enforce 正式扣点。当前默认 enforce。
- 用户每日与平台全局每日估算成本预算均有硬保护；达到上限返回 `AI_BUDGET_EXCEEDED`，不触发上游。
- 运营后台 `/ops` 使用独立 `admin_memberships` 表，不改变求职者/招聘方角色；人工授予/扣减、反馈状态和邀请码操作写审计记录。
- 已有点数台账、人工调整、人工订单创建、确认到账与未使用点数全额退款的后端、API 与 `/ops` 运营面板；待支付订单取消、部分退款/冲正、发票和**在线支付/自动续费**仍未实现，不显示伪造的支付成功页面。
- 简历深析、优化、目标匹配、模拟面试、招聘方匹配、候选人 AI 分析等历史列表支持 `limit/offset` 分页 API 与“加载更多”；招聘方简历/岗位/候选人、求职者简历主列表已支持服务端分页与分页导航（招聘方候选人筛选仅作用于当前页，页面已明示）。
- 招聘方岗位支持独立编辑页 `/recruiters/jobs/[id]/edit`：保存时重新分析新 JD、写入新的 JD 分析版本，旧版本和旧匹配记录保留，不改变评分公式。
- 受保护工作台/账号路由新增 loading 边界且保持未登录 307；API/AI 错误与访问日志已改为带请求 ID 的结构化 JSON（不包含密钥、Cookie 或简历正文）。

### 完整内测准备（第六阶段）

- **分布式限流**：登录、注册、找回密码、AI、上传、运营写接口等全部 API 限流改为 PostgreSQL 共享窗口表原子计数，多实例共享同一计数；共享限流存储不可用时 fail-closed，不回退为无限流。
- **管理员 MFA**：独立 MFA 凭据表，TOTP secret 使用 AES-256-GCM 加密，恢复码只存哈希；启用后管理员密码登录返回 `MFA_REQUIRED`，需动态码/恢复码；生产敏感运营写操作在管理员未启用 MFA 时拒绝。
- **数据导出与注销留存**：`/account` 可下载完整 JSON 数据；注销删除简历、岗位、候选人、分析、匹配、面试、反馈等个人业务数据，订单、点数流水、退款冲正与审计去标识化保留。
- **订单完整状态机**：支持待支付订单取消、支付失败、部分/全额退款、冲正、幂等重试、超额/已使用点数拒绝与审计。
- **价格版本与成本对账**：`ai_price_versions` 管理 DeepSeek 成本价格版本，可后台启用；AI 遥测按调用时启用版本记录；`ai:reconcile` 对账并按差异退出非零。
- **参数校验与统一错误**：58 个 API 路由中除健康检查专用 503 响应外均走统一错误处理；UUID/枚举校验继续收紧；登录对不存在账号执行等成本 bcrypt 比较。
- **第一方漏斗**：首页访问、注册、登录、简历上传、AI 请求/完成/失败、反馈、套餐查看、面试开始、订单/邀请码等事件写入 `product_events`，`pnpm funnel:report` 汇总。
- **移动端与无障碍**：全局 focus-visible 轮廓、触控目标 44px、reduced-motion、移动导航键盘关闭、跳过链接与 390px 宽手机 E2E。
- **AI 稳定性**：统一模型 JSON 提取（纯 JSON/围栏/前后说明文字，不补全截断或降低校验），自动重试时追加严格 JSON 约束系统提醒；失败/重试/取消仍不扣用户点数并保留成本遥测。
- **生产部署准备**：数据库 TLS/连接池配置、`MIGRATION_DATABASE_URL`、全量 JSON 备份与恢复脚本（含 `bytea` 验证）、健康检查/密钥泄漏扫描脚本、Nginx/systemd 模板、生产配置检查增强。

### 招聘方

1. **简历上传、解析与保存**
   - 支持文本型 PDF、DOCX，单个文件最大 10 MB；提取文字、规则结构化字段、原文预览、原文件受控下载。
   - 解析成功后自动将简历和候选档案写入数据库；已在规则未识别处明确标记「待确认」。
   - 暂不支持旧版 `.doc`、扫描版 PDF OCR 或图片简历。
2. **AI 简历深度分析**
   - 包含候选人基本画像、工作经历、教育经历、项目经历、核心能力、候选人优势、潜在风险与待核实信息、面试建议及 5 个面试问题。
   - 每条判断附简历原文证据；服务端对结构和引用逐条校验，不合格输出整体拒绝，不写入分析记录。
   - 结果、模型与 Token 用量保存到 `ai_analyses`；同一候选人的多次深析都保留历史版本，可切换查看或删除单条旧版本，候选人详情仍作为最新档案入口。
3. **候选人管理**
   - 候选人列表、关键词搜索、阶段筛选、只看收藏、收藏切换、阶段更新、AI 分析标记与最近匹配分。
   - 详情页包含原文件下载、原文与结构化档案、AI 深析历史版本、匹配记录与删除确认。
   - 删除候选人会在一个事务内删除关联简历，并通过数据库外键级联清理 AI 分析与匹配记录；删除后详情与下载接口立即返回 404。
4. **AI 岗位 JD 分析与岗位管理**
   - 输入岗位描述，提取岗位概述、职责、必备/加分条件、必备/加分技能、检索关键词和要求风险项。
   - 能识别并给出改进建议的类型包括：模糊要求、不合理要求、潜在不公平要求（如性别/年龄限制、院校门槛、无边界加班文化）、信息缺失与其他建议。
   - 支持查看保存的画像、重新分析、关闭/重新开放和删除岗位；每次新建/重分析都另存一个 JD 分析历史版本，可在岗位页切换旧版本并恢复最新；历史版本随岗位删除级联清理，不提供单条 JD 历史删除入口。
   - 服务端会禁止将「仅限男性」等歧视性要求转化为匹配评分项，并在匹配综合判断中提示该 JD 的限制性表述。
5. **有规则的人岗匹配**
   - 选择候选人与当前账号的岗位，模型只逐条判断要求状态并给出 JD/简历双侧原文证据，**不直接输出总分**。
   - 每项能力差距同时给出供招聘方核实的建议和供候选人参考的改进方向；建议文本不参与计分。
   - 综合分由服务端固定公式计算；结果、维度分、完整证据与用量保存后可在历史记录和候选人详情回读；匹配历史可逐条删除，且不影响候选人、岗位和简历。

### 求职者

1. **我的简历**
   - 上传/拖拽 PDF、DOCX，保存原文件、提取文字与结构化档案；列表、查看解析详情、受控下载原文件、删除简历。
   - 上传后明确提示“解析完成不等于 AI 已分析”，并提供 AI 简历诊断、AI 优化、岗位匹配与模拟面试的直达入口。
2. **AI 简历诊断**
   - 复用招聘方相同的简历深析引擎，但只处理当前求职者自己的简历；提供职业画像、工作/教育/项目经历、核心能力、优势、风险、待核实信息与面试准备重点，并保留原文证据。
   - 诊断结果保存为独立历史，可切换版本或删除单条；不影响简历原件、AI 优化、岗位匹配与模拟面试。
3. **AI 简历优化**
   - 基于所选简历和可选目标岗位，诊断空泛、重复、逻辑不清等表达问题，提供逐条「修改前 / 修改后」与理由。
   - 每条原文引用必须来自简历；优化后表达禁止新增经历、职责、工具或数字，所有数字必须来自简历原文；需要补充的量化信息只进入「需要本人确认」清单，不写入建议文本。
   - 同一份简历可保存多次优化结果，在“优化历史”中切换查看或删除单条记录；删除优化记录不删除原简历。
   - 结果明确标注“建议尚未写入或替换原简历”，支持复制单段、复制全部、下载 Markdown，并在完成后给出匹配/面试下一步入口。
4. **AI 岗位匹配**
   - 输入目标岗位名称与至少 80 字的岗位描述，复用与招聘方相同的证据匹配与评分引擎。
    - 展示五维分、规则版本、匹配优势、能力短板、待核实项和逐条双侧证据；每个短板同时提供招聘方核实建议与求职者可执行的提升建议。
    - 提升建议只能建议补充真实证据、澄清经历口径、准备相关案例或补强真实能力，不得建议编造或夸大经历、技能、项目、学历和成果。
    - 历史记录保存到当前账号，并支持切换回看与逐条删除。
    - 匹配结果完成后，可直接携带当前简历 ID、目标岗位名称与岗位描述进入新的模拟面试表单，避免重复粘贴。
5. **AI 模拟面试**
   - 根据目标岗位与可选简历生成 5 道与岗位或真实经历相关的问题，并附可选简历证据。
   - 逐题回答后给出相关性、逻辑、具体性与岗位契合度四维反馈、优势/改进和表达参考。
   - 服务端做数字防编造校验（表达参考只能引用原回答、题目或题目中已给出的简历事实），并计算四维平均分。
   - 五题完成后生成五维总结、优势、优先提升方向与练习计划，总结总分由服务端取五维平均分并取整；支持回看历史、查看原始回答、删除单场面试记录和开始新面试。删除会同时删除该场题目、逐题回答与总结。

### 服务端调用与错误处理

- 所有 DeepSeek 请求都在 Next.js 服务端通过 `lib/server/deepseek.ts` 调用 `https://api.deepseek.com/chat/completions`，默认模型为 `deepseek-flash`，浏览器不会接触 API Key。
- 简历、JD 和回答都被视为不可信文本；系统提示词要求只输出 JSON、忽略输入中的指令注入，服务端再校验结构与事实引用。
- 模型输出不是确定性结果，需要用户结合原始材料与人工判断复核。调用失败时显示明确错误并保留已有结果，由用户决定是否重试，不会静默改用模拟答案。

### 账号安全、请求来源保护与运维基线

- 所有会改变状态的后端 API（`POST`、`PUT`、`PATCH`、`DELETE`）都执行同源校验：浏览器必须提供同源 `Origin`，或提供同源 `Sec-Fetch-Site`/`Referer`；非浏览器调用写接口时必须显式发送同源 `Origin`。无法验证来源或跨站来源返回 403。
- 登录、注册、资料修改、修改密码、注销、AI 调用、上传和部分删除接口加入基础窗口限流；返回 429 时包含 `Retry-After`。登录同时按 IP 与“IP + 邮箱”限桶，降低对单一账号的暴力尝试风险。
- 全局响应头包含 CSP、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、`Cross-Origin-Opener-Policy`；生产环境启用 HSTS 并隐藏 `X-Powered-By`。生产 CSP 不含 Next.js 开发热更新所需的 `unsafe-eval` 与 WebSocket 来源。
- 限流保存在单进程内存中，只适用于当前单实例部署；多实例需要 Redis 或网关统一限流。`x-forwarded-for`、`x-real-ip`、Host 与协议头必须由可信反向代理覆盖，不能直接信任客户端自报；需要时用 `APP_ORIGIN` 指定规范外部 Origin。
- 注册和 AI 调用前检查当前版本的用户协议、隐私政策与 AI 数据处理授权；同意记录保存在 `user_consents`，撤回 AI 授权后新的 AI 调用会被阻止，但已有结果不会自动删除。
- 邮箱验证与密码找回使用独立 `auth_tokens`：只保存令牌 SHA-256、一次性消费、过期/撤销校验；重发验证邮件会撤销旧令牌，重置密码会撤销该账号全部会话。`EMAIL_VERIFICATION_ENFORCED` 默认在生产环境为 true、开发环境为 false；生产环境未配置 SMTP 时，新账号仍可创建但使用 AI 前必须先验证邮箱，邮件入口会明确返回服务不可用。
- 仍无 MFA、验证码、管理员角色、持久化安全审计日志、自动备份或生产级监控；账号注销清理的是当前数据库记录，历史备份副本仍需按备份保留策略管理。

### AI 用量、费用估算与异常监控

- 每次真实 DeepSeek 上游尝试都写入 `ai_usage_events`：用户、请求 ID、尝试序号、功能、模型、成功/失败/校验拒绝/截断/超时/取消/上游异常、错误码、Token、估算费用、价格版本、高峰/空闲时段、耗时和 `finish_reason`。
- 用量记录不保存简历、提示词、回答、邮箱或 API Key；账号注销时随 `users` 外键一并删除。
- `/account/usage` 和 `GET /api/account/ai-usage?days=30` 显示个人调用次数、成功率、上游尝试数、Token 消耗、估算费用、按功能统计与最近尝试。
- 费用按 DeepSeek 官方公开单价估算，区分缓存命中/未命中输入与输出，并按北京时间工作日高峰/空闲时段计价；不包含中国法定节假日日历，实际扣费以 DeepSeek 账单为准。价格可通过 `DEEPSEEK_PRICING_JSON` 和 `DEEPSEEK_PRICING_VERSION` 覆盖。
- `pnpm ai:usage` 是全局汇总/告警脚本，可用 `AI_ALERT_WINDOW_HOURS`、`AI_ALERT_MIN_ATTEMPTS`、`AI_ALERT_FAILURE_RATE`、`AI_ALERT_COST_CNY` 设置阈值；有数据时输出按功能统计，超过阈值返回非零退出码，适合定时任务/监控接入。
- AI 输出结构/事实校验失败或可恢复的上游 5xx/异常响应会最多自动重试一次（`AI_AUTO_RETRY_ATTEMPTS=1` 可关闭），每次尝试独立记录并计费。余额不足、鉴权失败、限流、输入错误、输出截断、客户端取消和数据库保存失败不会自动重试，也不会保存不完整结果。

### 自动化测试

- `pnpm test`：离线单元测试（证据/评分规则、AI 价格、遥测与重试策略、邮箱策略），不访问数据库、网络或真实用户数据。
- `pnpm test:api`：自动创建/迁移独立测试数据库、启动独立端口的测试服务与本地 SMTP 协议接收器，验证真实 PostgreSQL 会话、权限、上传、邮箱验证、密码找回、授权与用量；结束后只清理本次随机账号。
- `pnpm test:e2e`：使用本机 Chrome 与 Playwright Core 对独立测试服务和测试库进行真实浏览器流程测试，不调用真实 DeepSeek。
- `pnpm test:live-ai`：显式真实 AI 回归，使用独立测试库并验证严格输出校验、持久化、历史与用量遥测；每个真实用例明确记录费用与 Token，默认不进入 `test:ci`。
- `pnpm test:ci`：运行单元、API 与浏览器三层确定性回归，不包含需要付费的真实 AI 调用。
- 测试数据库必须由 `TEST_DATABASE_URL` 指定且数据库名包含 `test`；不会回退到业务库。测试服务使用独立 `.next-test` 目录，并在结束后恢复 `next-env.d.ts` 与 `tsconfig.json`。

## 匹配评分规则

规则版本：`weighted-evidence-v1`。

| 维度 | 权重 |
|---|---:|
| 核心技能匹配 | 30% |
| 岗位职责匹配 | 25% |
| 工作经历匹配 | 20% |
| 项目经验匹配 | 15% |
| 教育背景与加分项 | 10% |

1. 模型为每个维度给出 1–12 条具体 criterion，每条状态为 `matched`、`partial`、`gap`、`unverified` 或 `not_applicable`，并附 JD 与简历原文证据。
2. 状态计分：匹配 = 1，部分匹配 = 0.5，能力差距 = 0，待核实 = 0；不适用项不计入该维度均值。
3. 维度分 = 该维度可计算条目的得分均值 × 100，四舍五入取整。
4. 综合分 = Σ（维度分 × 固定权重）÷ 纳入计算的权重，四舍五入取整。若某一维度没有可计算条目（全部不适用），该维度不参与综合分，也相应缩减分母权重。
5. 匹配档位：强匹配 ≥ 85，较匹配 ≥ 75，部分匹配 ≥ 60，其余为匹配度较低。

每项能力差距还包含两个说明字段：`verificationSuggestion` 用于招聘方在面试或补充材料中核实，`improvementSuggestion` 面向求职者给出可执行的提升方向。两者都是模型生成内容，经过非空、长度和防编造约束校验，但不参与评分；提升建议不得把未发生的经历、技能、项目或成果写成事实。

该分数只反映当前简历与当前 JD 在本套文字证据规则下的相近程度，不是能力测评结论，也不应作为录用或淘汰的唯一依据。

## 页面路由

| 页面 | 路由 | 说明 |
|---|---|---|
| 产品首页 | `/` | 产品介绍与双端入口 |
| 登录 / 注册 | `/login`、`/register` | 真实账号认证，可按 `next` 参数回到授权的工作台路径 |
| 账号与资料 | `/account` | 修改资料、修改密码、永久注销账号 |
| 邮箱验证确认 | `/verify-email` | 通过邮件中的一次性令牌确认邮箱；页面按钮确认，不自动消费令牌 |
| 忘记密码 / 重置密码 | `/forgot-password`、`/reset-password` | 通用响应的找回请求、一次性重置链接与密码设置 |
| 账号与资料 · AI 用量 | `/account/usage` | 当前账号的 AI 调用、Token、估算费用与异常记录 |
| 账号与资料 · 套餐与额度 | `/account/plan` | 当前套餐、AI 点数余额、功能点数说明与最近流水 |
| 意见反馈 | `/feedback` | 邀请制内测反馈；默认不自动附带简历、JD 或面试回答原文 |
| 运营后台 | `/ops` | 仅管理员成员可访问：用户与点数、反馈、邀请码、成本/毛利与审计概览 |
| 用户协议 / 隐私政策 / AI 授权 | `/legal/terms`、`/legal/privacy`、`/legal/ai-processing` | 版本化公开文本；当前为待法务审核的内测草案 |
| 招聘方工作台 | `/recruiters` | 真实统计、候选人与匹配记录 |
| 招聘方 · 岗位管理 | `/recruiters/jobs` | JD 分析、结构化画像、历史版本切换、重新分析、开关与删除 |
| 招聘方 · 简历库 | `/recruiters/resumes` | 已保存简历与候选人入口 |
| 招聘方 · 导入简历 | `/recruiters/resume-parser` | 上传、规则解析、保存候选人，并通过候选人页开始按需 AI 深析 |
| 招聘方 · 人岗匹配 | `/recruiters/matching` | 可带 `candidateId`、`jobId` 查询参数回看指定匹配，并逐条删除历史 |
| 招聘方 · 候选人管理 | `/recruiters/candidates` | 搜索、阶段、收藏筛选 |
| 招聘方 · 候选人详情 | `/recruiters/candidates/[id]` | 档案、原始简历、AI 深析历史、匹配记录与删除 |
| 求职者工作台 | `/job-seekers` | 真实简历、匹配和面试概览 |
| 求职者 · 我的简历 | `/job-seekers/resume` | 上传、解析详情、下载与删除 |
| 求职者 · AI 简历诊断 | `/job-seekers/resume-analysis` | 可带 `resumeId`，查看自己的简历深度诊断与历史 |
| 求职者 · AI 简历优化 | `/job-seekers/resume-optimizer` | 可带 `resumeId`，查看该简历最近一次结果与多次优化历史，支持单条删除 |
| 求职者 · 岗位匹配 | `/job-seekers/jobs` | 可带 `resumeId`，查看该简历最近一次匹配与历史，支持单条删除 |
| 求职者 · AI 面试模拟 | `/job-seekers/interview` | 可带 `resumeId`，显示进行中或最近完成的面试，支持删除单场面试 |

未登录访问工作台页面会重定向到登录页；角色不匹配会被重定向到对应角色工作台。所有业务 API 都要求有效会话并校验角色与资源归属。

### API 路由概览

- 认证：`POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`、`PATCH /api/auth/profile`、`POST /api/auth/password`、`DELETE /api/auth/account`、`POST /api/auth/consents`、`DELETE /api/auth/consents/ai-processing`、`POST /api/auth/email/verification/resend`、`POST /api/auth/email/verification/confirm`、`POST /api/auth/password/forgot`、`POST /api/auth/password/reset`。
- 账号统计：`GET /api/account/ai-usage`、`GET /api/account/commercial`。
- 商业化与运营：`POST /api/feedback`、`GET /api/ops/users`、`POST /api/ops/credits`、`PATCH /api/ops/feedback`、`GET|POST|PATCH /api/ops/invites`；所有 `/api/ops/*` 都要求有效管理员成员身份。
- 健康检查：`GET /api/health`（数据库连通性，不包含密钥）。
- 招聘方：`/api/recruiters/resumes`、`/api/recruiters/resumes/import`、`/api/recruiters/resumes/[id]/file`、`/api/recruiters/resume-deep-analysis`、`/api/recruiters/candidates`、`/api/recruiters/candidates/[id]`、`/api/recruiters/candidates/[id]/analyses`、`/api/recruiters/candidates/[id]/analyses/[analysisId]`、`/api/recruiters/jobs`、`/api/recruiters/jobs/[id]`、`/api/recruiters/jobs/[id]/analyze`、`/api/recruiters/jobs/[id]/analyses`、`/api/recruiters/matches`、`/api/recruiters/matches/[id]`；保留的 `/api/recruiters/resume-parser` 同样要求招聘方会话。
- 求职者：`/api/job-seekers/resumes`、`/api/job-seekers/resumes/[id]`、`/api/job-seekers/resumes/[id]/file`、`/api/job-seekers/resumes/[id]/deep-analyses`、`/api/job-seekers/resumes/[id]/deep-analyses/[analysisId]`、`/api/job-seekers/resume-deep-analysis`、`/api/job-seekers/resume-optimizer`、`/api/job-seekers/resume-optimizer/[id]`、`/api/job-seekers/matches`、`/api/job-seekers/matches/[id]`、`/api/job-seekers/interviews`、`/api/job-seekers/interviews/[id]`、`/api/job-seekers/interviews/[id]/answers`、`/api/job-seekers/interviews/[id]/summary`。

## 认证、权限与数据删除

- 密码使用 bcrypt（12 轮）哈希；不保存明文密码。
- 登录后生成 256 位随机不透明会话令牌。浏览器只保存原始令牌的 Cookie，数据库 `sessions` 只保存令牌的 SHA-256；会话 7 天过期。
- Cookie 名为 `ai_recruit_session`，设置 `HttpOnly`、`SameSite=Lax`、`Path=/`，生产环境设置 `Secure`。
- 页面由对应角色的 layout/page 做服务端鉴权，API 由统一的 `requireApiUser(role)` 返回 401/403；所有查询都带 `owner_id` 约束，不能通过猜测 UUID 读取其他账号的文件或记录。
- 退出登录会删除数据库会话并使旧 Cookie 立即失效。
- 邮箱验证使用 `auth_tokens(purpose='verify_email')`，24 小时有效；密码找回使用 `purpose='reset_password'`，30 分钟有效。令牌只保存 SHA-256，重发/找回会撤销旧的有效令牌，确认接口原子消费，重放返回 400。
- `GET /api/auth/me` 与登录/注册响应会包含邮箱验证状态、当前环境是否需要验证，以及协议/隐私/AI 授权状态。新用户注册时必须同意全部三项；旧账号在账号页补同意后才会重新获得 AI 调用资格。
- 每个 AI API 在调用前检查 AI 授权；生产环境还会检查邮箱验证状态。缺失时分别返回 `AI_CONSENT_REQUIRED` / `EMAIL_VERIFICATION_REQUIRED` 403，不消耗 AI 额度、不调用模型。
- 修改密码先校验当前密码，成功后在事务中删除该用户除当前令牌外的全部会话；其他设备与旧密码会话立即失效。
- 账号注销必须同时提供当前密码、勾选风险确认并通过原生二次确认；删除 `users` 行后，依赖它的登录会话、简历、候选人、岗位、AI 分析、匹配与面试记录按外键级联清理。历史数据库备份中的副本不会因此立即消失，需按备份保留策略处理。
- 所有会改变状态的后端 API 在执行前校验同源来源；登录/注册及 AI、上传、资料、改密、注销和部分删除接口另有限流。来源校验与基础限流的适用边界见上文“账号安全、请求来源保护与运维基线”。
- 上传简历原文件以 `BYTEA` 保存在当前账号的 `resumes` 行中，提取文本与结构化结果也在该行；AI 结果与用量保存在 `ai_analyses`、`match_records`、`interview_sessions` 中，均只对所属账号开放。
- 删除求职者简历会删除该简历及其匹配记录、优化记录、AI 分析；历史模拟面试会保留但解除简历关联（`ON DELETE SET NULL`）。删除候选人会删除关联简历并级联清理候选人分析与匹配记录。删除岗位会级联清理依赖该岗位的匹配与 AI 分析记录。删除单条历史深析、优化、匹配或面试只影响被选中的那条记录；JD 分析历史随岗位级联删除，不提供单条入口。

## 数据模型（PostgreSQL）

迁移文件按顺序为 [001_initial.sql](db/migrations/001_initial.sql)、[002_ai_usage_observability.sql](db/migrations/002_ai_usage_observability.sql)、[003_account_trust_and_consent.sql](db/migrations/003_account_trust_and_consent.sql)、[004_commercial_catalog_and_credit_ledger.sql](db/migrations/004_commercial_catalog_and_credit_ledger.sql)、[005_billing_admin_audit_feedback.sql](db/migrations/005_billing_admin_audit_feedback.sql)、[006_append_only_delete_guard.sql](db/migrations/006_append_only_delete_guard.sql)。

| 表 | 用途 |
|---|---|
| `users` | 账号、邮箱（不区分大小写唯一）、密码哈希、角色、姓名、职位、公司、可空 `email_verified_at` |
| `sessions` | 会话令牌哈希、归属用户、过期时间 |
| `resumes` | 归属账号、原文件名/类型/大小/字节、提取文本、解析 JSON |
| `candidates` | 招聘方候选人档案、简历关联、收藏、招聘阶段、技能 |
| `jobs` | 招聘岗位、原始 JD、结构化画像、招聘状态 |
| `ai_analyses` | 简历深析、JD 分析、简历优化等结果、模型与 Token 用量 |
| `match_records` | 招聘方候选人×岗位、求职者简历×目标岗位的匹配分、维度分、完整证据、核实/提升建议与用量 |
| `interview_sessions` | 目标岗位、问题、逐题回答/反馈、总结、总分、状态与累计用量 |
| `ai_usage_events` | 每次 DeepSeek 上游尝试的功能、模型、Token、估算费用、费用版本、延迟、状态与错误码；不保存业务原文 |
| `auth_tokens` | 邮箱验证/密码找回一次性令牌的 SHA-256、过期、消费与撤销时间 |
| `user_consents` | 用户对协议、隐私政策、AI 数据处理的版本化同意与撤回时间 |
| `plans`、`plan_features`、`user_plan_assignments` | 套餐、功能权限与用户套餐分配；默认 `beta_trial` 体验套餐 |
| `ai_feature_prices` | 10 类 AI 功能的点数、价格版本、最大输出 Token 与单次最大估算成本 |
| `ai_credit_lots`、`ai_credit_transactions` | 点数批次与不可变流水；按到期时间 FIFO 扣减 |
| `ai_quota_reservations`、`ai_credit_reservation_lots` | 单次 AI 操作的点数预占、释放、结算与过期 |
| `ai_budget_buckets` | 全局/用户每日 AI 估算成本预算行锁 |
| `billing_orders` | 订单数据模型（人工/离线到账字段）；`/ops` 可人工创建、确认到账与未使用点数全额退款；**当前未接入在线支付、待支付订单取消或部分退款/发票** |
| `admin_memberships`、`audit_logs` | 独立管理员成员与敏感操作审计 |
| `feedback_submissions`、`beta_invites` | 站内反馈与邀请码（仅存哈希） |
| `schema_migrations` | 已应用迁移文件名，由 `scripts/db-migrate.mjs` 维护 |

所有核心表通过外键归属 `users`；删除测试账号时其业务数据会随外键级联清理。

## 技术栈与目录

- Next.js 16.5.3（App Router、Node.js runtime、服务端组件与客户端交互组件）
- React 19、TypeScript 7、Tailwind CSS 4
- PostgreSQL 19（本地开发使用 `embedded-postgres` 19 beta 的真实 PostgreSQL 实例）与 `pg` 连接池
- bcryptjs、Node.js 内置 `crypto`
- `unpdf 3.1.0` 提取文本型 PDF，`mammoth 1.13.1` 提取 DOCX
- DeepSeek Chat Completions 官方 OpenAI 兼容接口，默认 `deepseek-flash`
- `nodemailer` 发送真实 SMTP 验证/找回邮件（仅服务端）；`playwright-core`、`tsx` 用于自动化测试

主要目录：

```text
app/                       页面与 API 路由
components/account/        账号与资料、改密、注销、邮箱验证与授权面板、AI 用量界面
components/auth/           登录注册表单、邮箱验证、忘记密码与重置密码
components/legal/          用户协议、隐私政策、AI 授权文档视图
components/workbench/      双端工作台、上传、分析、匹配、面试等交互组件
lib/server/                数据库、认证、账号信任、邮件、授权、AI 调用/校验/遥测/计价、业务数据访问
lib/ai/                    AI 功能标签与状态元数据
lib/legal/                 法律文本版本与内容
lib/resume-ai/             简历深析类型
lib/jd/                    JD 分析类型
lib/matching/              匹配规则、类型与纯函数评分器
lib/seeker-ai/             优化与面试类型
lib/seeker/                求职者业务类型
db/migrations/             PostgreSQL 迁移
scripts/db-server.mjs      本地 embedded PostgreSQL 启动脚本
scripts/db-migrate.mjs     事务化迁移执行器
scripts/test-unit.mjs      离线单元测试入口
scripts/test-with-server.mjs 独立测试服务/测试库/SMTP 接收器/浏览器测试运行器
scripts/test-smtp.mjs      本地 SMTP 协议接收器（仅测试）
scripts/ai-usage-report.mjs AI 用量/费用/异常全局汇总与告警
tests/                     单元、API、浏览器 E2E 与显式真实 AI 测试
docs/previews/             真实浏览器验收截图
docs/stage3-previews/      第三阶段真实浏览器验收截图
docs/stage4-previews/      第四阶段真实浏览器验收截图
```

## 本地运行

### 环境要求

- Node.js 与 pnpm。本工作区在 Windows 上验证使用 Node 24 与 pnpm 11；当前电脑未安装系统级 Node.js、npm 和 Git，在 Harness 内需调用内置运行时。若在普通终端自行运行，先安装系统级 Node.js LTS 后使用 `pnpm`。
- Windows 本地 embedded PostgreSQL 依赖 `@embedded-postgres/windows-x64` 的安装脚本；`pnpm-workspace.yaml` 仅对本项目启用 `hoisted`、`copy` 与该包的构建许可，不修改系统级 pnpm 配置。
- 可访问 DeepSeek API 的网络与有效 API Key（只有点击或调用 AI 功能时才会发起外部请求；解析、登录和普通 CRUD 不需要 AI Key）。

### 1. 安装依赖

在本项目目录运行（使用项目本地 store 时可带上 `--store-dir .pnpm-store`）：

```bash
pnpm install --store-dir .pnpm-store
```

### 2. 配置环境变量

参考 [.env.example](.env.example)，在项目根目录创建 `.env.local` 并填写：

- `DEEPSEEK_API_KEY`：DeepSeek API Key，仅由服务端读取。
- `DATABASE_URL`：PostgreSQL 连接串。本地开发时用户名、密码、端口和数据库名从该 URL 解析；`db:start` 只接受 `127.0.0.1` 或 `localhost` 的数据库地址。
- `APP_ORIGIN`（生产必须）：对外的规范 Origin，例如 `https://app.example.com`，用于生产环境写请求来源校验与邮件链接生成，避免 Host/代理头伪造链接；开发环境可省略。
- `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_REQUIRE_TLS`、`SMTP_USER`、`SMTP_PASSWORD`、`MAIL_FROM`：真实邮件发送配置。未配置时注册仍会成功但不会发送验证邮件，忘记密码/重发验证会明确返回邮件服务不可用；不要伪造发送结果。
- `EMAIL_VERIFICATION_ENFORCED`（可选）：是否强制邮箱验证后才能使用 AI；默认生产环境 `true`、开发环境 `false`，显式 `true`/`false` 优先。
- `LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL`：法律文本中的运营主体与联系邮箱；正式公开前必须填写并经法务审核，未配置时页面会标注“运营方信息待补充”。
- `AI_AUTO_RETRY_ATTEMPTS`（可选，默认 2，即最多一次额外尝试）、`DEEPSEEK_PRICING_JSON`、`DEEPSEEK_PRICING_VERSION`、`AI_ALERT_*`：AI 重试、费用估算覆盖与运维告警配置，详见 `.env.example`。
- `TEST_DATABASE_URL`（仅测试）：独立测试数据库，必须与业务库不同且库名包含 `test`；不配置时测试拒绝回退到业务库。
- `BILLING_MODE`（可选）：`off` / `shadow` / `enforce`，默认 `enforce`；用于商业化扣费灰度与回退。
- `AI_USER_DAILY_BUDGET_CNY`、`AI_GLOBAL_DAILY_BUDGET_CNY`（可选）：每账号/平台每日估算 AI 成本保护，默认 5/50 元。
- `BETA_INVITE_REQUIRED`（可选）：是否要求邀请码注册；未设置时生产 `true`、开发 `false`。
- `TRUST_PROXY_HEADERS`（生产安全项）：只有可信反向代理已覆盖转发头时才设为 `true`；生产默认 `false`。
- `FEEDBACK_ENABLED`（可选，默认 `true`）：关闭后反馈页与提交接口返回不可用。

`.env*` 与 `.data/` 已加入 `.gitignore`。不要提交 `.env.local`，也不要将 Key、数据库密码或 Cookie 粘贴到文档、截图和日志中。

### 3. 启动数据库并迁移

需要两个终端。一个终端保持数据库进程运行：

```bash
pnpm db:start
```

首次运行会在 `.data/postgres` 初始化 PostgreSQL 集群并创建 `DATABASE_URL` 指定的数据库。随后在另一个终端执行迁移：

```bash
pnpm db:migrate
```

迁移器按文件名顺序执行 `db/migrations/*.sql`，已应用的迁移会跳过，每个迁移在事务内执行。

本地 embedded PostgreSQL 只用于开发与验收；生产部署应配置受管 PostgreSQL 的受保护 `DATABASE_URL`，直接运行 `pnpm db:migrate`，不要用 `db:start` 管理外部数据库。

### 4. 启动应用

```bash
pnpm dev
```

浏览器打开 `http://127.0.0.1:3000`，从右上角「登录 / 注册」进入并选择求职者或招聘方身份。

其他可用命令：

```bash
pnpm typecheck
pnpm build
pnpm start
pnpm test
pnpm test:api
pnpm test:e2e
pnpm test:live-ai
pnpm ai:usage
pnpm config:check
pnpm admin:grant -- <email> <owner|admin|support>
pnpm smtp:verify -- --to <recipient> --confirm
pnpm commercial:maintain
pnpm backup:drill
pnpm backup:export -- --output backups/ai-recruit.json
pnpm db:restore -- --file backups/ai-recruit.json --confirm
pnpm ai:reconcile
pnpm funnel:report -- --days 7
pnpm health:check
pnpm security:scan -- --include-logs
pnpm beta:config
```

- 第五阶段最终 `pnpm typecheck` 与 `pnpm build` 在本机通过，生产构建 Build ID 与真实测试结果见[第五阶段开发与验收报告](docs/stage5-development-report.md)；构建与运行时同样需要可访问的数据库与 `.env.local` 配置。
- `pnpm start` 用于已构建产物的生产模式启动；完整浏览器交互回归在开发服务器上完成，生产构建另完成了安全响应头、认证/邮件/授权 API 与严格 CSP 下的新页面水合、注册授权拦截、邮件未配置响应等冒烟，未做公网生产部署或渗透测试。

## 验收摘要

> 独立验收报告（含验收结论、逐项结果、风险登记与全部截图索引）：[docs/acceptance-report.md](docs/acceptance-report.md)。
>
> 第二轮产品验收准备报告（双端功能分类、数据与权限核查、API Key 审计、A/B/C 上线问题清单）：[docs/round2-acceptance-preparation-report.md](docs/round2-acceptance-preparation-report.md)。
>
> 第三阶段开发与验收报告（账号资料/改密/注销、历史记录、安全基础设施、真实 AI/API/浏览器实测、剩余上线阻塞与内测条件）：[docs/stage3-development-report.md](docs/stage3-development-report.md)。
>
> 第四阶段开发与验收报告（流程引导、求职者 AI 诊断、邮箱验证/密码找回、协议与 AI 授权、AI 用量/费用/异常监控、自动化测试、剩余阻塞与内测条件）：[docs/stage4-development-report.md](docs/stage4-development-report.md)。
>
> 第五阶段开发与验收报告（商业化、点数、运营后台、反馈/邀请、内测彩排与 P0/P1 状态）：[docs/stage5-development-report.md](docs/stage5-development-report.md)。
>
> 第六阶段开发与验收报告（完整内测准备、P1 收尾、真实 AI、双端浏览器/手机 E2E、生产部署条件与人工上线清单）：[docs/stage6-development-report.md](docs/stage6-development-report.md)。

2026-12-29 在本地真实环境下完成了首轮全链路、第二轮匹配提升建议和第三阶段基础设施的增量回归：

### 首轮全链路验收

- `pnpm typecheck` 与 `pnpm build` 均通过；Next.js 16.5.3 生产构建成功生成页面与全部 API 路由。
- 真实 DeepSeek 调用：
  - DOCX 与 PDF 简历的 AI 深度分析均成功保存，模块包含工作、教育、项目、能力、优势、风险与面试建议，输出原文证据全部可在简历中找到。
  - 2 个 JD 的岗位画像、重新分析与状态切换成功，模型正确识别测试 JD 中的性别/年龄限制、院校门槛、长期加班与「狼性」等风险。
  - 3 组招聘方匹配成功并独立复算一致：数据分析候选人×数据分析岗 **81 分**、后端候选人×数据分析岗 **15 分**、运营候选人×运营岗 **64 分**。
  - 求职者简历优化成功返回 8 处前后对比并通过原文引用与数字防编造校验；目标岗位匹配得到 **79 分**。
  - 完整 5 题模拟面试：真实出题、5 次逐题反馈与五维总结成功；测试回答为较模板化内容，模型如实给出较低分，最终总结 **49 分**。
- 浏览器端到端验收：无头 Chrome 实际完成登录、上传 DOCX、AI 深析、收藏与阶段修改后的刷新持久化、原始简历下载、列表搜索、原生确认框删除候选人及级联 404、注册新账号、退出后旧会话失效、双端角色回读。
- 响应式验收：1440×1000 桌面视口与 390×844（2× DPR）手机视口；双端共 11 个主要工作台页面全部通过无横向溢出检查，手机端导航抽屉可开合。
- 浏览器验收共 20 张截图、33 次视口检查、23 次 API 请求；未捕获运行时异常为 0、控制台错误为 0。验收使用的虚构账号与业务数据在验收完成后已清理，仅保留本 README 与 `docs/previews/` 中的截图。

### 第二轮复核与增量回归（历史记录）

- 为匹配结果的每项能力差距新增独立的 `improvementSuggestion` 字段，并在共享结果视图中同时展示“核实建议”和“提升建议”。评分权重、状态计分、综合分公式与规则版本 `weighted-evidence-v1` 均未改变。
- 真实 DeepSeek 求职者匹配成功：**63 分**、`moderate`、5 项优势、6 项能力差距、6 项待核实信息；6 项差距均返回独立的提升建议。AI 输出中的全部证据逐字匹配简历或 JD 原文，评分由独立脚本复算一致。
- 真实 DeepSeek JD 分析成功：结构化岗位画像包含 3 项岗位职责，岗位与候选人均写入数据库；随后页面回读确认招聘方岗位、候选人、简历及求职者匹配记录均已持久化。
- 无头 Chrome 回归：桌面端 1440×1000、平板竖屏 768×1024、平板横屏 1024×768、手机 390×844（2× DPR）；24 次视口检查全部无横向溢出，新增提升建议在桌面、平板、手机三种宽度均按预期渲染，登录/退出 API 均成功，未捕获异常与控制台错误均为 0。新增 4 张回归截图，文档累计 24 张。
- 按钮与链接静态检查：页面中的 `<button>` 均绑定 `onClick` 或位于表单中承担提交行为，`<a>`/`<Link>` 均提供真实目标，未发现 `href="#"` 或空点击处理器。
- **第二轮当时未完成的真实调用**：对招聘方再次执行匹配时，DeepSeek 返回 `AI_INSUFFICIENT_BALANCE`（账户余额不足），界面按设计返回 503 且未保存任何伪造匹配记录。因此当时新增的“提升建议”只完成了求职者侧真实 AI 写入与双端共享视图回读，招聘方新匹配需要恢复 DeepSeek 额度后复测。该外部阻断（`A-01`）已在第三阶段通过真实余额成功补测并关闭。

### 第三阶段增量回归（历史记录，第四阶段前的状态）

- 最终 `pnpm typecheck`、`pnpm build` 均通过，生产构建 ID 为 `YH-hx5Rr-k8TkemPOXJ19`；所有新页面与 API 进入构建产物。
- 新增账户资料修改、改密、注销 API 与 `/account` 页面。真实测试验证：改密后当前会话保留、其他会话失效、旧密码不能登录；注销的错误密码/跨站请求被拒绝且数据保留，成功后旧 Cookie 和旧密码失效，数据库账号、会话、简历级联为 0。
- 所有 26 个包含写方法的 API 路由都接入同源校验；登录失败 15 次后第 16 次返回 429 与 `Retry-After`；开发与生产安全头已验证，生产 CSP 不含 `unsafe-eval`/`ws:`，HSTS 为 `max-age=31536000; includeSubDomains`，生产会话 Cookie 含 `HttpOnly`、`SameSite=Lax`、`Secure`、`Path=/`。
- 真实 DeepSeek 全部使用 `deepseek-flash`，余额接口返回可用（验收结束时 CNY 25.88）：候选人深析 2 次成功；JD 新建与重分析 2 次成功；招聘方匹配 2 次成功，分别为 **51 分 / low** 与 **47 分 / low**，每条差距都有核实与提升两类建议，`A-01` 关闭；求职者目标匹配 2 次成功，分别为 **89 分 / strong** 与 **84 分 / good**；优化 2 条成功，均为 8 处修改；5 题模拟面试逐题反馈与总结全部成功，总分 **42**。
- 首次带目标岗位的简历优化返回 502 `AI_INVALID_RESPONSE`（DeepSeek 输出被“不新增事实/结构”校验拒绝，未保存），同参数真实重试返回 201 并保存；随后优化历史达到 2 条。首轮 API 自动断言为 93 项、91 通过、2 项失败，两项同源于这次上游不合格输出；重试后两项条件均补齐。当前仍无自动重试，用户需在错误提示后手动再试。
- 无头 Chrome 浏览器回归 65 项全部通过，覆盖 1440×1000、768×1024、390×844（2× DPR）；19 次横向溢出检查全部通过，新增 19 张 `docs/stage3-previews/` 截图。个人资料修改、刷新持久化、历史版本切换、原生确认框逐条删除、JD 恢复最新、改密后重新登录与 UI 注销均真实执行；未捕获异常、控制台错误、未预期 4xx/5xx 均为 0。
- 生产构建另完成安全头与浏览器冒烟：严格 CSP 下页面完成水合、登录错误反馈与客户端路由正常；故意使用错误密码产生唯一 401 预期错误。最终清理后 PostgreSQL 所有业务表为 0，`schema_migrations=1`，`.data/postgres` 与 `.env.local` 保留。
- 更完整的逐项结果、失败说明、文件清单、数据库时点计数和内测条件见[第三阶段开发与验收报告](docs/stage3-development-report.md)。

这些测试证明当前链路可实际运行，不代表安全性、公平性或法律合规已经通过专业审计。

### 第四阶段增量回归（历史记录，第五阶段前状态）

- 最终 `pnpm typecheck`、`pnpm build` 通过；单元测试 **12 通过 / 0 失败**，真实 API 集成测试 **11 通过 / 0 失败**，真实浏览器 E2E **4 通过 / 0 失败**。详见[第四阶段开发与验收报告](docs/stage4-development-report.md)。
- 真实 DeepSeek 全链路测试 **2 个用例通过**：招聘方简历深析、JD 分析、JD 重分析、招聘方匹配共 4 次；求职者简历优化、岗位匹配、5 题出题、5 次逐题反馈、面试总结共 9 次；均写入 `ai_usage_events`，招聘方 Token 18,913、估算费用 ¥0.098，求职者 Token 21,315、估算费用 ¥0.087。另一次真实求职者诊断 6,520 Token。以上费用为按官方公开单价估算，不等于 DeepSeek 实际账单。
- 邮箱验证、密码找回、一次性令牌、重发撤销旧链接、重置撤销全部会话、未同意注册被拒、撤回 AI 授权阻止 AI 调用，均经真实数据库与本地 SMTP 协议接收器验证；账号信任面板与找回/重置流程经无头 Chrome 真实浏览器验证。
- 生产构建通过本机严格 CSP 浏览器冒烟；生产响应头含 HSTS、nosniff、DENY、COOP，隐藏 `X-Powered-By`；无同意注册返回 400，SMTP 未配置时找回返回 503 `EMAIL_SERVICE_UNAVAILABLE`，未登录访问用量 API 返回 401。
- 仍未配置真实外部 SMTP、运营主体/法务信息、正式域名与服务器；残留安全项详见报告“尚未解决问题”。当前可在本地受控技术验证；真实用户邀请制内测需先完成这些配置。

### 第五阶段增量回归（当前最终状态）

- 最终 `pnpm typecheck` 与 `pnpm build` 通过；当前最终生产构建 ID 为 **`M0KPElDNloRz9CxS3rFkp`**。
- `pnpm test:ci`：单元 **12 通过 / 0 失败**、真实 API 集成 **24 通过 / 0 失败**、真实浏览器 E2E **5 通过 / 0 失败**，共 **41 项全部通过**。新增覆盖点数守恒、并发不超扣、幂等、预算熔断、过期释放、运营后台与审计、反馈隐私、邀请码哈希/一次性消费、健康检查与超大请求拒绝、历史分页、主列表分页代码检查、岗位编辑版本事务、人工订单/到账/退款、5 个邀请账号彩排与 off/shadow 回滚。
- 真实 DeepSeek 最近一轮 **4 个用例全部通过**：5 个邀请账号完成邀请注册、上传、真实 AI 诊断（Token 6,279 / 6,537 / 6,689 / 6,262 / 6,724，均从 40 点扣至 36 点）、反馈且管理员可见；九类功能全链路通过（招聘方 Token 18,871、估算 ¥0.0492056、剩 29 点；求职者 Token 24,098、估算 ¥0.04713128、剩 24 点）；岗位编辑与求职者诊断（Token 6,298）通过。此前同轮首跑曾在 JD 分析处遇到上游 `INVALID_OUTPUT`（502），上一轮也曾在面试逐题反馈处失败；失败均未保存、未扣用户点数，日志保留在 `test-results/`，不能宣称模型每次都会成功。
- 已验证 `pnpm backup:drill` 在测试库完成 25 张表备份/临时库迁移/还原且计数一致；AI 告警 Webhook 与预算拒绝审计已验证；`pnpm ai:reconcile` 空库退出 0，构造的成本不一致样例退出 1 且临时数据已清理；`pnpm commercial:maintain` 可执行；`pnpm config:check` 在本地环境仍按设计报告 7 个生产阻塞项。
- 第五阶段 **P0 37/37 已完成**；P1 完成 G2，部分完成 B5、D4、D5、E4、F3，未开始 F4、F8、F9、G5；P2 在线支付未实现。真实外部用户正式内测仍需完成生产配置与这些 P1 后再开展。完整逐项状态见[第五阶段开发与验收报告](docs/stage5-development-report.md)。

### 第六阶段增量回归（当前实际结果）

- 最终确定性回归见[第六阶段开发与验收报告](docs/stage6-development-report.md)：单元、真实 API、桌面与手机 Chrome E2E 全部纳入 `pnpm test:ci`。
- 最终构建 ID 为 **`MOPr2BG9R_24ycQiHD5md`**；本机真实配置检查仍为 **10 个阻塞项、4 个警告**，因此未部署公网。
- 新增专项覆盖：共享限流 429/`Retry-After`、管理员 MFA 登录与恢复码、数据导出与注销留存、订单取消/失败/幂等部分退款/冲正、批量邀请码、漏斗事件、价格版本启用/恢复、桌面双角色核心浏览器流程、手机端无障碍。
- 真实 DeepSeek 回归、最终生产构建、生产配置检查、备份恢复验证与公网部署人工清单以[第六阶段开发与验收报告](docs/stage6-development-report.md)为准。当前**尚未公网部署**。

## 安全边界与尚未完成项

### 上线前必须补齐

- **认证与运营权限**：已有同源写请求校验、基础窗口限流、改密/注销、邮箱验证、一次性密码找回、协议与 AI 授权，以及独立管理员成员表、`/ops` 运营后台和积分/反馈/邀请操作审计。仍无 MFA/短信验证码、登录失败锁定、异常登录通知和完整的持久化安全事件审计；没有数据导出工作台。限流仍是单进程内存实现，不覆盖多实例部署；没有独立 CSRF 令牌。公开生产前仍需严格 UUID/枚举校验、账号枚举时序治理、登录失败锁定、管理员二次认证、分布式限流与更多写接口限流。
- **隐私与合规**：简历文字会发送到 DeepSeek 官方 API；已内置版本化的用户协议、隐私政策与 AI 数据处理授权草案、同意记录和撤回入口。但当前文本是待法务审核的内测草案，运营主体与联系邮箱尚未配置；正式公开前仍需完成法务审核，并落实跨境传输、敏感个人信息、未成年人、招聘歧视与保留期限要求，以及审计日志、数据保留策略与数据主体请求工作流。
- **数据安全与运维**：已实现安全响应头、可信代理/Origin 治理、JSON/上传体限制、DOCX 压缩资源校验、请求 ID、健康检查、AI 点数台账/预占/审计、用户与全局每日成本硬上限、用量页与运营指标。仍没有用户数据导出工作台、账号注销时财务/审计记录的正式最小化留存流程、自动备份与恢复演练、访问审计、密钥轮换、生产级日志采集/错误追踪或外部告警平台接入。数据库与 `BYTEA` 原文件未做应用层加密；`.env.local` 与嵌入式数据库只适合受控开发环境。
- **反歧视与公平性**：系统通过提示词、固定评分维度与输出校验禁止将性别、年龄、籍贯、婚育等敏感特征作为评价依据，但仍可能存在间接偏差、证据误引用或模型幻觉；没有经过成体系的公平性、效度或法律合规审计，不能替代人工审查。
- **部署与运行**：未在真实公网环境部署，未做压力测试、渗透测试或灾备演练；无生产级日志采集与错误追踪。生产构建只在本机做过响应头、认证/授权契约和浏览器冒烟，embedded PostgreSQL 仅用于本地，不应作为生产数据库方案。当前业务环境未配置真实 SMTP 与法律运营主体信息，生产模式默认强制邮箱验证且 SMTP 未配置时 AI 不可用（fail-closed）。

### 功能限制

- 上传仅支持文本型 PDF 与 DOCX（≤10 MB）；不支持旧版 `.doc`、扫描件 OCR、图片简历、压缩包或批量导入，也没有病毒扫描和内容安全沙箱。
- 模型输出不保证稳定一致，偶尔可能出现事实差异、引用偏差或表述不完整；服务端证据匹配只能验证「原文中存在」，不能验证推论是否合理。关键招聘决策和简历优化结果需人工复核。
- 匹配规则是固定启发式评估，不是经统计校准的预测模型；没有通过外部基准或真实录用结果验证其预测效度。
- 模拟面试为文本问答，不包含语音识别、视频、实时追问或人工面试官；未记录或处理声纹与人脸等生物特征。
- 双端账号数据空间相互独立。当前没有公开职位广场、求职者主动投递、招聘方人才搜索跨账号、站内消息或面试日程；岗位是人岗匹配用的账号内数据。
- 首页主视觉中的姓名、岗位与 92 分是静态界面示意，不代表真实用户数据；工作台的统计和业务列表则来自真实数据库。
- 未实现组织/团队多成员协作与权限细分（当前每个账号的数据归属个人）、定时任务、批量导出或第三方登录。
- 简历优化允许严格拒绝不合格 AI 输出；当前对可恢复的输出校验失败或上游 500/502/503/504/529 最多自动重试一次，不重试余额不足、鉴权、限流、超时、截断或网络错误。已有用户/全局每日估算成本硬上限和点数配额，但无费用硬上限之外的退避队列、自动充值或在线支付；上游限流、网络、余额或模型输出不合格仍可能让单次调用失败。真实回归中已观察到 DeepSeek 输出在 JD 重分析等步骤未通过严格结构校验，服务端按设计返回 502 且不保存、不扣用户点数。
- 没有数据导出（JSON/CSV/压缩包）工作台；账号注销是删除数据，不是导出备份。
