# AI Recruit 第二轮产品验收准备报告

| 项目 | 内容 |
|---|---|
| 报告编号 | `AI-RECRUIT-R2-PREP-2026-12-29-01` |
| 项目名称 | AI Recruit — AI 求职与招聘辅助平台 |
| 当前阶段 | 第二轮产品验收准备（只读核查与上线差距评估） |
| 报告日期 | 2026 年 12 月 29 日 |
| 基线版本 | Next.js 16.5.3 · Production Build ID `381QbG1DD3um3yLubhh-P` |
| 核查基线 | [第一轮验收报告](acceptance-report.md) 与当前工作区源码、迁移、构建产物及本地运行状态 |
| 本轮约束 | **不新增功能、不重构、不修改已通过验收的业务模块**；本轮未发起新的真实 AI 调用 |

> 本报告是**产品验收准备与上线差距评估**，不是上线批准书。报告不会因为功能已实现、页面可展示或构建通过，就降低安全、隐私、数据与运维门槛。

## 结论摘要

| 评审问题 | 结论 |
|---|---|
| 是否具备进入第二轮产品验收的范围与材料 | **可以进入**。双端功能、实现属性、数据血缘、权限与外部依赖已逐项盘点 |
| 当前是否满足“开发验收全部关闭” | **否**。招聘方新匹配因 DeepSeek 余额不足尚未完成复测（`A-01`） |
| 当前是否具备正式上线条件 | **否**。除 `A-01` 外，还存在必须解决的安全、隐私、数据库与运维前置项 |
| 当前是否允许用模拟结果补齐 DeepSeek 失败项 | **不允许**。失败保持未通过并记录，需恢复真实服务后补测 |
| 推荐推进方式 | 以“**功能范围可验收、上线条件未满足**”为前提进入第二轮产品验收；关闭 A 类并完成招聘方匹配复测后，重新进行上线评审 |

**总体判断：**

本轮上线差距清单共 **37 项**：A 类必须解决 **14 项**、B 类建议上线前解决 **13 项**、C 类可上线后迭代 **10 项**。

1. 产品功能已形成完整双端闭环，AI 业务入口均为真实服务端调用，业务数据均写入真实 PostgreSQL；工作台不存在 mock 业务结果。
2. 当前唯一明确的**外部测试阻断**是 DeepSeek 返回余额不足，导致招聘方“新增提升建议后的匹配”复测未完成；应用正确返回 503 且未保存任何伪造结果。
3. 当前上线评审应判定为**不通过**。必须完成本报告 A 类问题、并由产品/业务/技术/法务共同确认风险后才能重新申请上线。
4. B 类建议在正式上线前解决；C 类可以在核心安全、隐私、数据与运维门槛关闭后迭代。

---

## 1. 功能盘点与实现属性

### 1.1 标记口径

本轮按“用户可见功能 / 真实行为”为单位拆分，同一功能可以同时具备多种属性：

- **真实 AI 调用**：服务端真实请求 DeepSeek Chat Completions；无模拟、无模板冒充。
- **真实数据库操作**：通过 `pg` 读写真实 PostgreSQL；不是静态 JSON 或浏览器本地数据。
- **前端交互**：由浏览器组件处理输入、上传、展开、筛选、菜单、确认框、路由与状态展示等。
- **演示内容**：只用于视觉说明，不读取账号数据，也不作为业务结果使用。
- **本地解析（非 AI）**：PDF/DOCX 文本提取与规则结构化由服务端本地库完成，不调用大模型。
- **服务端规则/校验（非 AI）**：证据存在性校验、数字防编造、总分计算、权重评分等由服务端确定性代码执行。

### 1.2 公共与账号能力（9 项）

| 编号 | 功能 | 真实 AI 调用 | 真实数据库操作 | 前端交互 | 演示功能 | 实际实现说明 |
|---|---|---|---|---|---|---|
| G-01 | 首页产品介绍、双端入口、导航与页脚 | 否 | 否 | 是 | 否 | 静态营销文案与路由链接；未登录访问工作台会跳转登录 |
| G-02 | 首页“AI 匹配工作台”示意卡：林晓 / 92% / AI 洞察 | 否 | 否 | 否（静态展示） | **是** | `aria-label` 与画面均标记“界面示意”；不使用候选人、岗位或 AI 结果数据 |
| G-03 | 用户注册（求职者 / 招聘方） | 否 | 是 | 是 | 否 | 表单 → `/api/auth/register` → `users` + `sessions`，同时设置会话 Cookie |
| G-04 | 用户登录 | 否 | 是 | 是 | 否 | bcrypt 校验密码；创建新会话；错误统一为“邮箱或密码不正确” |
| G-05 | 退出登录与会话撤销 | 否 | 是 | 是 | 否 | `POST /api/auth/logout` 删除 `sessions` 行并过期 Cookie；旧 Cookie 立即失效 |
| G-06 | 页面与 API 角色鉴权、账号数据隔离 | 否 | 是 | 是（重定向） | 否 | 招聘方/求职者 layout 与页面 guard；20 个业务 API 均要求对应角色；资源查询带 `owner_id` |
| G-07 | 工作台外壳、双端导航、个人信息菜单与手机抽屉 | 否 | 否 | 是 | 否 | 真实用户名/邮箱展示；移动端抽屉可开合；无假消息通知 |
| G-08 | 加载状态、错误提示、空状态 | 否 | 否（展示 API 状态） | 是 | 否 | 上传、AI 调用、匹配、面试提供加载与错误反馈；空列表/空记录有对应空状态；API 错误不清空已有成功结果 |
| G-09 | 电脑 / 平板 / 手机响应式布局 | 否 | 否 | 是 | 否 | 已验证 1440×1000、768×1024、1024×768、390×844（2× DPR）无横向溢出 |

### 1.3 招聘方端（15 项）

| 编号 | 功能 | 真实 AI 调用 | 真实数据库操作 | 前端交互 | 演示功能 | 实际实现说明 |
|---|---|---|---|---|---|---|
| R-01 | 招聘方工作台统计、近期候选人与最近匹配 | 否 | 是 | 是 | 否 | 统计和最近记录由当前账号的 `jobs`、`candidates`、`match_records` 等真实查询生成 |
| R-02 | 简历上传、PDF/DOCX 解析、原文件与候选人入库 | 否（本地解析） | 是 | 是 | 否 | `unpdf`/`mammoth` 提取文本，校验扩展名、MIME、文件签名与 ≤10MB；`resumes` 保存 `BYTEA` 原文件、原文与解析 JSON；`candidates` 同时创建 |
| R-03 | 规则结构化档案、原文预览与下载前查看 | 否（本地规则） | 是 | 是 | 否 | 基于章节标题、日期、联系方式、技能分隔符等规则提取；失败/缺失字段以“待确认”提示，不冒充 AI |
| R-04 | AI 简历深度分析 | **是** | 是 | 是 | 否 | 点击按钮后才发送已提取文本；八模块分析；evidence 逐字校验；成功保存 `ai_analyses(kind='resume_deep')` |
| R-05 | 候选人列表、搜索、阶段筛选、只看收藏 | 否 | 是 | 是 | 否 | 列表初值来自 `GET /api/recruiters/candidates`；搜索和筛选在浏览器已加载列表上执行，不改变数据库 |
| R-06 | 候选人详情、原文与结构化档案、最近 AI 分析、匹配记录 | 否 | 是 | 是 | 否 | 详情页按账号 + 候选人 ID 读取 `candidates`、`resumes`、最新 `ai_analyses` 和 `match_records` |
| R-07 | 收藏与招聘阶段更新 | 否 | 是 | 是 | 否 | `PATCH /api/recruiters/candidates/[id]`；`is_favorite` / `stage` 更新并刷新页面持久化 |
| R-08 | 原始简历受控下载 | 否 | 是 | 是 | 否 | `/api/recruiters/resumes/[id]/file` 鉴权后从 `resumes.file_bytes` 返回附件 |
| R-09 | 候选人删除及关联数据清理 | 否 | 是 | 是（原生确认框） | 否 | 事务内锁定候选人，删除关联 `resumes` 行；候选人、分析与匹配由外键级联删除；删除后接口 404 |
| R-10 | 简历库 | 否 | 是 | 是 | 否 | 当前账号已保存简历列表，关联候选人与原文件名；受账号隔离保护 |
| R-11 | 输入 JD、AI 分析并保存岗位 | **是** | 是 | 是 | 否 | `/api/recruiters/jobs` 调用 DeepSeek；原型画像保存到 `jobs.structured_profile`，完整分析快照保存到 `ai_analyses(kind='jd_analysis')` |
| R-12 | 查看结构化 JD 画像与重新分析 | **是**（仅重新分析时） | 是 | 是 | 否 | 查看时读取已保存画像；重新分析成功后更新 `structured_profile` 并追加分析快照；失败保留原画像 |
| R-13 | 岗位关闭 / 重新开放 / 删除 | 否 | 是 | 是 | 否 | `PATCH` 修改 `jobs.status`；`DELETE` 按 `owner_id` 删除；关联匹配/分析按外键级联 |
| R-14 | 招聘方 AI 人岗匹配 | **是** | 是 | 是 | 否 | 模型逐条给出五维状态与双侧原文证据；综合分由服务端 `weighted-evidence-v1` 计算；保存 `match_records(kind='recruiter_candidate_job')`。**首轮真实调用通过；增量回归中新结构匹配复测被 DeepSeek 余额阻断，见 `A-01`** |
| R-15 | 匹配历史、维度证据、优势、差距、核实建议与提升建议 | 否（读取已保存结果） | 是 | 是 | 否 | 从 `match_records.analysis` / `dimension_scores` 回读；`improvementSuggestion` 与 `verificationSuggestion` 同时展示，提升建议不参与评分 |

### 1.4 求职者端（10 项）

| 编号 | 功能 | 真实 AI 调用 | 真实数据库操作 | 前端交互 | 演示功能 | 实际实现说明 |
|---|---|---|---|---|---|---|
| S-01 | 求职者工作台统计、最近简历、匹配与面试 | 否 | 是 | 是 | 否 | 统计和最近记录来自当前账号 `resumes`、`match_records`、`interview_sessions` 真实数据 |
| S-02 | 上传/拖拽 PDF、DOCX 简历并保存解析结果 | 否（本地解析） | 是 | 是 | 否 | 支持进度状态与错误提示；原文件、原文和解析 JSON 写入 `resumes`；不调用 DeepSeek |
| S-03 | 简历列表、展开解析详情、原文与下载 | 否 | 是 | 是 | 否 | `GET /api/job-seekers/resumes` 与详情接口；原文件受控下载，按 `owner_id` 隔离 |
| S-04 | 删除简历及关联清理 | 否 | 是 | 是（原生确认框） | 否 | 删除 `resumes`；匹配记录与优化分析级联删除；历史模拟面试保留但 `resume_id` 置空 |
| S-05 | AI 简历优化（可选目标岗位与 JD） | **是** | 是 | 是 | 否 | DeepSeek 生成前后对比；服务端校验 `original` 原文存在、`revised` 不新增简历外数字；保存 `ai_analyses(kind='resume_optimization')` |
| S-06 | AI 目标岗位匹配 | **是** | 是 | 是 | 否 | 输入目标岗位和 JD（≥80 字符）；模型产出证据和状态，服务端按固定规则计分；保存 `match_records(kind='seeker_resume_target')` |
| S-07 | 匹配记录切换与回看 | 否 | 是 | 是 | 否 | 读取当前账号已保存历史；无历史时显示空状态 |
| S-08 | AI 模拟面试出题并创建会话 | **是** | 是 | 是 | 否 | 目标岗位 + 可选 JD/简历；真实生成 5 题；结果写入 `interview_sessions`（初始 `active`） |
| S-09 | 逐题回答、四维反馈与表达参考 | **是** | 是 | 是 | 否 | 保存到 `interview_sessions.answers` JSONB；行锁 + 预期索引防止并发覆盖；服务端计算总分并做数字防编造校验 |
| S-10 | 面试综合总结、历史/原始回答回看与新面试 | **是**（生成总结时） | 是 | 是 | 否 | 五题完成后生成五维总结；总结总分由服务端取平均值；保存 `summary`、`overall_score`、`status='completed'`、累计用量 |

### 1.5 盘点结论

- 共盘点 **34 项产品级能力**：公共与账号 9 项、招聘方 15 项、求职者 10 项。
- 可触发真实 AI 调用的业务能力共 **9 项**：`R-04`、`R-11`、`R-12`、`R-14`、`S-05`、`S-06`、`S-08`、`S-09`、`S-10`。
- **唯一纯演示内容是 `G-02` 首页示意卡**；其余工作台、匹配、面试、统计均为真实数据或真实服务行为。静态营销文案与功能说明属于前端展示，不计为业务数据。
- PDF/DOCX 提取与规则结构化、证据校验、数字校验、匹配评分、面试总分计算不是 AI 模型决策；它们与 AI 调用分层存在。
- 候选人搜索/阶段/收藏筛选在浏览器侧对已加载结果执行；初始列表是真实数据库数据。
- 未发现在工作台使用 mock 候选人、mock 岗位、mock 匹配记录或预置假 AI 结果。

---

## 2. 注册、登录、权限隔离、数据保存与删除的实际实现

### 2.1 注册

- 入口：`POST /api/auth/register`，前端表单在 [auth-form.tsx](../components/auth/auth-form.tsx)。
- 字段校验：邮箱格式与长度、姓名 1–50 字符、密码至少 8 个字符且不超过 72 字节、角色只能是 `seeker` 或 `recruiter`；招聘方必须有公司/团队，职位、公司字段限制 60/100 字符。
- 密码以 bcrypt 12 轮哈希保存；邮箱统一转小写，并以 `lower(email)` 唯一索引防止大小写绕过重复注册。
- 注册使用数据库事务：写入 `users` 后写入一条 `sessions`；成功后设置 Cookie 并返回 201；重复邮箱返回 409。
- 当前**没有**邮箱验证、验证码、邀请制或招聘方企业资质审核；角色由注册者自行选择。
- 密码只要求长度，不要求复杂度，也不检查弱密码或泄露密码库。

### 2.2 登录、会话与退出

- 登录使用邮箱 + 密码；不存在用户与密码错误统一返回“邮箱或密码不正确”，降低账号枚举风险。
- 会话令牌由 32 字节随机数生成（base64url，约 256 位熵）；数据库 `sessions` 只保存 SHA-256 摘要。
- 会话有效期 7 天；Cookie 名 `ai_recruit_session`，`HttpOnly`、`SameSite=Lax`、`Path=/`，生产环境 `NODE_ENV=production` 时 `Secure`；注册/登录设置 `maxAge`，退出清除并置 `maxAge=0`。
- 读取会话时按 `token_hash` 与 `expires_at > now()` 查询；过期会话记录当前不会自动清理，也没有“退出全部设备/查看登录历史”功能。
- 退出调用 `POST /api/auth/logout`：按令牌哈希删除 `sessions` 行并清空 Cookie；已验证旧 Cookie 立即失效。
- 浏览器未使用 `localStorage`、`sessionStorage`、`document.cookie` 保存会话；Cookie 之外未发现本地存储访问。

### 2.3 角色与权限隔离

- 页面层：招聘方与求职者 layout 及页面分别检查当前用户与角色；未登录重定向 `/login`，角色不符重定向到对应角色工作台。
- API 层：24 个 API 路由中 4 个为认证接口，**20 个业务 API 全部调用 `requireApiUser("recruiter" | "seeker")`**；未登录 401、角色不符 403、数据库不可用 503。
- 资源层：简历、候选人、岗位、分析、匹配和面试查询都绑定当前 `owner_id`；按猜测 UUID 读取其他账号资源会返回 404/403。真实简历原文件下载同样受角色与会话保护。
- 账号角色隔离已通过真实注册、登录、退出、未登录访问、跨角色工作台跳转、旧会话失效等验证。
- 当前权限模型是**个人账号级**：没有组织/团队共享、管理员、审核员、只读角色或账号停用/回收流程。
- 招聘方和求职者数据空间彼此独立；系统没有跨账号的人才库或候选人共享。

### 2.4 数据保存与删除

| 操作 | 实际入口 | 保存/删除行为 | 关联与保留 |
|---|---|---|---|
| 注册 | `/api/auth/register` | 新建 `users` + `sessions`，同一事务 | 会话失败则注册回滚 |
| 登录 | `/api/auth/login` | 新增 `sessions` 行 | 旧会话不主动撤销，允许多会话；无上限 |
| 退出 | `/api/auth/logout` | 删除当前 `sessions` 行、清 Cookie | 已过期会话不会自动删除 |
| 招聘方上传简历 | `/api/recruiters/resumes/import` | 事务中写 `resumes` + `candidates` | 删除候选人时一并删除关联简历 |
| 求职者上传简历 | `/api/job-seekers/resumes` | 写 `resumes` | 不生成候选人、不触发 AI |
| 招聘方简历深析 | `/api/recruiters/resume-deep-analysis` | 成功后写 `ai_analyses(kind='resume_deep')` | 删除候选人/简历时级联删除 |
| 招聘方 JD 分析 / 重分析 | `/api/recruiters/jobs`、`/api/recruiters/jobs/[id]/analyze` | 写 `jobs`（或更新 `structured_profile`）并写 `ai_analyses(kind='jd_analysis')` | 失败不覆盖成功画像；首次创建失败不保存岗位 |
| 招聘方匹配 | `/api/recruiters/matches` | 写 `match_records(kind='recruiter_candidate_job')` 并更新候选人 `updated_at` | 删除候选人、简历或岗位时级联删除 |
| 求职者优化 | `/api/job-seekers/resume-optimizer` | 写 `ai_analyses(kind='resume_optimization')` | 删除简历时级联删除 |
| 求职者匹配 | `/api/job-seekers/matches` | 写 `match_records(kind='seeker_resume_target')` | 删除简历时级联删除 |
| 面试会话 | `/api/job-seekers/interviews` 及子路由 | 写 `interview_sessions`，后续更新 `answers` / `summary` / `usage` | 删除简历时 `resume_id` 置空，面试历史保留 |
| 删除简历 | `DELETE /api/job-seekers/resumes/[id]` | 删除 `resumes` 行 | 匹配记录、`ai_analyses` 随 `resume_id` 级联；历史面试保留但解除关联 |
| 删除候选人 | `DELETE /api/recruiters/candidates/[id]` | 事务锁定候选人并删除关联 `resumes` 行 | `candidates`、`ai_analyses`、`match_records` 由外键级联删除 |
| 删除岗位 | `DELETE /api/recruiters/jobs/[id]` | 删除当前账号 `jobs` 行 | 依赖岗位的匹配与分析记录级联删除 |
| 删除账号 | **无用户入口** | 当前只能由数据库管理员执行 SQL | `users` 外键可级联清理业务数据；未提供自助注销、数据导出或管理员操作审计 |
| 删除面试历史 | **无** | 表结构定义 `abandoned` 状态且界面有“已结束”标签，但未发现用户删除或主动结束接口 | 历史面试只能随账号级联清理 |
| 管理测试数据 | 控制台脚本/人工 SQL | 本轮验收通过数据库管理员脚本按邮箱清理测试用户 | 清理后所有 8 张业务表为 0，`schema_migrations` 保留 1 条 |

---

## 3. 简历上传、分析结果、岗位与匹配记录的数据存储方式

### 3.1 数据库总览

- 数据库：本地 PostgreSQL 19.0（embedded-postgres），连接池 `pg`，`DATABASE_URL` 来自 `.env.local`；原始文件与结构化结果均存数据库，不使用对象存储。
- 8 张业务表 + 1 张迁移表：`users`、`sessions`、`resumes`、`candidates`、`jobs`、`ai_analyses`、`match_records`、`interview_sessions`，以及 `schema_migrations`。
- 数据表定义见 [001_initial.sql](../db/migrations/001_initial.sql)。当前所有业务表计数为 0，说明验收账号和业务数据已清理；数据库结构保留。
- 数据库模块在浏览器端会直接抛出错误，业务数据访问模块同样带服务端保护；所有 SQL 使用参数占位符。

### 3.2 简历上传数据

- **表**：`resumes`。
- **关键字段**：`id`、`owner_id`、`title`、`file_name`、`file_type`（`pdf | docx`）、`mime_type`、`file_size`、`file_bytes BYTEA`、`extracted_text TEXT`、`character_count`、`parsed_data JSONB`、`created_at`、`updated_at`。
- **写入者**：招聘方通过 [recruiter-data.ts](../lib/server/recruiter-data.ts) 的导入函数写 `resumes` 同时写 `candidates`；求职者通过 [seeker-data.ts](../lib/server/seeker-data.ts) 只写 `resumes`。
- **文件处理**：服务端先验证 multipart 类型、单文件、空文件、大小 ≤10MB、扩展名、MIME、PDF `%PDF-` 头或 DOCX ZIP + `word/document.xml` 签名，再由 `unpdf`/`mammoth` 提取。文件名会清理控制字符与路径分隔符。
- **解析产物**：`parsed_data` 保存结构化基本信息、教育、工作、项目、技能、工作年限估算、提取方式、页数与规则分析；`extracted_text` 保存原始提取文本。
- **原文件读取**：受控路由按 `resumes.id` + `owner_id` 取 `file_bytes` 并以附件返回；列表不读取文件字节，仅读取摘要字段。
- **外部发送边界**：上传与规则解析本身不调用 DeepSeek；用户单独点击 AI 深析、优化或匹配时，发送给 DeepSeek 的是数据库中的**提取文字**及原岗位/回答文本，不是原始 PDF/DOCX 文件。浏览器不接收 DeepSeek Key。
- **候选人档案**：[recruiter-data.ts](../lib/server/recruiter-data.ts) 从 `parsed_data` 派生候选人姓名、邮箱、电话、城市、当前角色/公司、工作年限标签与前 80 个技能，写入 `candidates`；`candidates.resume_id` 唯一并指向 `resumes.id`。

### 3.3 简历分析结果

| 分析类型 | 存储位置 | 主要内容 | 回读方式 |
|---|---|---|---|
| 简历深度分析 | `ai_analyses`（`kind='resume_deep'`） | `resume_id`、`candidate_id`、模型、prompt/completion/total tokens、`usage JSONB`、完整 `result JSONB` | 候选人详情按 `owner_id + candidate_id` 读取最新记录；候选人列表判断是否存在深析 |
| 简历优化 | `ai_analyses`（`kind='resume_optimization'`） | `resume_id`、模型与用量、整体诊断、逐条修改前后对比、需确认信息 | `/job-seekers/resume-optimizer?resumeId=...` 读取该简历最新优化结果 |
| JD 分析 | `jobs.structured_profile` + `ai_analyses`（`kind='jd_analysis'`） | 岗位画像存于岗位行；每次创建/重分析追加一条完整分析快照及 token 用量 | 岗位列表读取当前 `structured_profile`；`analysisModel` 从最新 `ai_analyses` 查询 |
| 模拟面试逐题与总结 | `interview_sessions`（不写 `ai_analyses`） | `questions`、`answers`（每次回答、四维分、反馈、参考回答、模型/用量）、`summary`、`overall_score`、累计 `usage`、`status`、`model` | 按 `owner_id` 读取会话历史与当前会话；各步骤在事务中追加 |
| 匹配记录 | `match_records` | 见下一节 | 按 `kind` 与 `owner_id` 读取历史 |

- `ai_analyses` 的 `kind` 约束还列出 `interview_questions / interview_answer / interview_summary`，但当前面试代码实际写入 `interview_sessions`，未发现这些 kind 的写入路径；这是结构上的可清理冗余，不影响当前数据一致性。
- AI 分析失败时：简历深析/优化/匹配在调用失败后不插入记录；JD 首次创建失败不保存岗位，重分析失败保留旧画像；面试仅在每个步骤成功后追加/更新。

### 3.4 岗位信息

- **表**：`jobs`。
- **字段**：`id`、`owner_id`、`title`、`company`、`department`、`location`、`employment_type`、`salary_range`、`openings`、`status`（open/closed）、`raw_description`、`structured_profile JSONB`、时间戳。
- **写入**：[job-data.ts](../lib/server/job-data.ts) 的事务先插入 `jobs`，再插入 `ai_analyses(kind='jd_analysis')`；重分析事务更新 `structured_profile` 并追加分析快照；关闭/重新开放更新 `status`；删除按 `owner_id` 执行。
- **结构化画像**：岗位概述、职责、必备/加分资格、必备/加分技能、关键词、模糊/不合理/潜在不公平问题项；分析中证据逐字来自 JD。
- **岗位与匹配关系**：`match_records.job_id` 指向 `jobs.id`；删除岗位会级联删除关联匹配与岗位分析。`listRecruiterJobs` 通过子查询统计匹配次数和平均分；平均分不是单独缓存的字段。

### 3.5 匹配记录

- **表**：`match_records`。
- **两种业务类型**（由 `kind` 约束）：
  - `recruiter_candidate_job`：`candidate_id`、`job_id`、`resume_id` 均必填，`target_title/target_description` 为空。
  - `seeker_resume_target`：`resume_id`、`target_title`、`target_description` 必填，`candidate_id`、`job_id` 为空。
- **字段**：`owner_id`、`kind`、`candidate_id`、`resume_id`、`job_id`、`target_title`、`target_description`、`overall_score`、`match_level`、`dimension_scores JSONB`、`analysis JSONB`、`model`、`usage JSONB`、`created_at`。
- **评分存储**：`dimension_scores` 实际保存完整 `MatchScoring` 对象（综合分、档位、五维分、权重、状态计分和规则版本 `weighted-evidence-v1`）；`overall_score` 和 `match_level` 另以独立列存储便于查询。
- **分析存储**：`analysis` 保存综合摘要、五维 criteria 状态与 `jdEvidence/resumeEvidence`、优势、能力差距（含 `verificationSuggestion` 和 `improvementSuggestion`）、待核实项。**匹配记录中的提升建议随 JSONB 持久化，没有独立列；评分不受建议文本影响。**
- **归属关系**：招聘方匹配 JOIN 岗位和候选人并绑定 owner；求职者匹配 JOIN 简历并绑定 owner。`match_records.owner_id` 与引用对象 owner 必须一致才能被读取。
- **实际运行状态**：首轮已验证招聘方 3 组匹配与求职者 79/63 分匹配可写入与回读；本轮新增提升建议在求职者匹配中真实写入并按相同内容展示 6 条。招聘方新结构匹配因余额不足未写入，见第 6 节。

### 3.6 当前数据状态与浏览端存储

- 截至本报告核查：`users=0`、`sessions=0`、`resumes=0`、`candidates=0`、`jobs=0`、`ai_analyses=0`、`match_records=0`、`interview_sessions=0`，`schema_migrations=1`。
- 当前应用处于“空数据库、可注册”的状态，无测试账号或隐藏示例数据；`pnpm db:start` 本地数据库仍在运行，应用登录页 HTTP 200。
- 浏览端未发现简历文本、分析结果或 API Key 写入 `localStorage`/`sessionStorage`；业务数据只在登录后通过同源 API 获取并渲染到页面内存。

---

## 4. API Key 是否仅存在于服务端环境变量

### 4.1 核查结论

**结论：是。当前 DeepSeek API Key 仅从服务端环境变量 `DEEPSEEK_API_KEY` 读取，不进入客户端源码、客户端静态构建产物、浏览器存储或数据库字段。**

### 4.2 核查证据

| 检查项 | 核查方法 | 结果 |
|---|---|---|
| 本地环境配置 | 仅读取 `.env.local` 的变量名，不输出值 | 仅存在 `DEEPSEEK_API_KEY`、`DATABASE_URL` 两个变量；Key 已配置 |
| 环境变量示例 | 阅读 `.env.example` | `DEEPSEEK_API_KEY=` 为空占位；`DATABASE_URL` 为占位连接串，无真实凭据 |
| 服务端读取点 | 全仓检索 `DEEPSEEK_API_KEY` / `process.env` | 业务读取只在 [deepseek.ts](../lib/server/deepseek.ts)（`isDeepSeekConfigured` 和 `createDeepSeekChatCompletion`）；数据库读取在 [db.ts](../lib/server/db.ts)；脚本读取 `DATABASE_URL` |
| 页面与客户端组件 | 搜索 `app/`、`components/` 中 `DEEPSEEK_API_KEY`、`process.env`、`NEXT_PUBLIC_` | 0 个匹配 |
| 客户端代码边界 | 扫描 15 个 `"use client"` 源文件是否引用 `@/lib/server/*` | 0 个客户端文件导入服务端模块 |
| 客户端静态产物 | 扫描 `.next/static` 与 `.next/dev/static` 下 148 个 `.js/.mjs/.css/.map/.json` 文件是否包含真实 Key 值 | 0 个文件包含真实 Key 值 |
| 浏览器存储 | 搜索 `localStorage`、`sessionStorage`、`document.cookie`、`indexedDB` | 未发现用于存储 Key 或会话的浏览器存储用法 |
| 上游请求位置 | 阅读 `createDeepSeekChatCompletion` | 仅服务端 `fetch` 到 `https://api.deepseek.com/chat/completions` 时添加 `Authorization: Bearer`；请求设置了 `cache: no-store`、`redirect: error` |
| 错误泄露防护 | 检查 `sanitizeUpstreamDetail` | 上游错误文本会移除 Key 原文、`Bearer ...` 与 `sk-...`，并截断至 200 字符；错误响应只返回面向用户的安全错误码/文案 |
| 仓库忽略 | `.gitignore` | `.env*` 被忽略，仅 `!.env.example` 保留；`.env.local` 当前确实存在 |
| 密钥泄露到结果 | 检查 AI 服务返回结构与前端使用 | 返回结果包含分析内容、模型与 token 用量，不包含 Key；API Key 不写入 `ai_analyses` 等表 |

### 4.3 仍需注意

- 这只证明 Key 不在客户端代码与客户端静态包中；**不能排除服务端主机被入侵、进程内存转储、日志误配置或构建缓存泄露**。
- `.env.local` 是本机普通文件；本地验收可接受，但生产禁止依赖开发者机器上的 `.env.local`。生产需要部署平台的密钥管理服务、最小访问权限、审计和定期轮换（见 `A-11`）。
- 本次为源码与构建产物静态扫描和代码审查，未做浏览器网络抓包逐请求审计、服务端内存抓取或第三方 CDN 资源审计。

---

## 5. 正式上线前必须解决的安全、隐私、数据库与运维问题

> 分类原则：  
> **A. 必须解决才能上线**＝不解决会造成未授权访问、隐私合规缺口、数据丢失、核心服务不可用或无法承担真实招聘决策风险；  
> **B. 建议上线前解决**＝大幅提升可靠性、安全保证或运营效率，但不一定是首个可用版本的必要条件；  
> **C. 可以上线后迭代**＝非核心能力或产品扩展，不得依赖它们弥补 A 类风险。

### A. 必须解决才能上线（上线阻断项）

| 编号 | 领域 | 当前状态与问题 | 风险 | 上线关闭标准 |
|---|---|---|---|---|
| **A-01** | AI 服务 / 验收 | DeepSeek 返回 HTTP 402 余额不足；招聘方匹配（含新 `improvementSuggestion`）真实调用未完成复测，详见第 6 节 | 核心付费能力不可用或不能确认新结构在招聘方真实链路工作 | 恢复额度/更换有效计费账户；招聘方真实匹配 201 成功；字段落库、页面展示、证据与评分复算通过；失败记录关闭 |
| **A-02** | 应用安全 | 未发现 CSRF token 或 Origin/Referer 校验；未发现认证/业务中间件；Cookie 仅为 `SameSite=Lax` | 状态变更 API（收藏、删除、报名/分析、退出、资料修改）缺少独立跨站请求防护，不能仅依赖 Cookie 属性 | 对 POST/PATCH/DELETE 增加 CSRF token 或严格 Origin/站点隔离校验；写操作增加自动化测试与日志 |
| **A-03** | 滥用防护 | 登录、注册、AI 分析、匹配、面试、上传接口无速率限制/锁定/CAPTCHA；无全局限流或 AI 配额 | 暴力破解、批量注册、恶意消耗 DeepSeek 余额、上传/解析资源耗尽 | 按 IP/账号/端点限流；登录失败退避与锁定策略；AI/上传配额；阈值告警与 429/Retry-After 处理 |
| **A-04** | 账号安全 | 注册不验证邮箱；无密码重置/找回流程；邮箱是唯一标识 | 无法确认邮箱归属，真实用户忘记密码即永久失去账号；可被垃圾注册占据邮箱 | 完成邮件验证、忘记密码/重置令牌、重置过期与单次使用；邮件发送服务有退信/滥用处理 |
| **A-05** | 传输与浏览器安全 | `/login` 响应未发现 CSP、HSTS、X-Frame-Options、X-Content-Type-Options、Referrer-Policy、Permissions-Policy；`X-Powered-By: Next.js` 可见；本地为 HTTP；`next.config.ts` 仅设置 devIndicators | 点击劫持、XSS 影响扩大、协议降级、信息泄露等浏览器层风险 | 生产 HTTPS/HSTS；由 Next/反向代理统一下发 CSP、frame-ancestors/X-Frame-Options、nosniff、Referrer-Policy、Permissions-Policy；关闭不必要的 Server 指纹；Secure Cookie 在 HTTPS 生效 |
| **A-06** | 隐私 / 法律基础 | 仅注册页一句“真实简历请确保已获得本人授权”；无隐私政策、服务条款、AI 处理告知、单独授权记录、DeepSeek 子处理者披露、跨境传输评估 | 真实简历和候选人个人信息进入数据库并发送给第三方 AI，缺少可证明的合法基础与告知同意 | 法务审阅的隐私政策/条款；上传前授权与 AI 处理告知；如需单独同意则记录版本/时间；数据处理协议和跨境评估完成 |
| **A-07** | 隐私生命周期 | 无自助账号注销、数据导出、数据主体删除请求流程；没有保留期限、自动化清理任务或备份中数据到期机制；账号删除只能 SQL | 无法响应访问/删除/更正请求；删除后备份可能继续保留；不符合上线隐私运营要求 | 提供注销/导出/删除请求流程；明确各类数据保留期限与删除 SLA；清理任务覆盖主库、缓存/日志与备份到期策略 |
| **A-08** | 敏感数据最小化 | 简历原文可含性别、年龄、籍贯、联系方式等；系统以提示词禁止模型使用这些特征，但没有展示前字段级脱敏、传输前最小化或日志分级脱敏机制 | “提示词禁止”不等于数据不发送；服务端日志/上游错误或分析结果可能带出敏感信息，法律风险仍高 | 在上传→解析→AI 调用路径定义最小必要数据；对非必要敏感特征做脱敏/伪匿名；日志/错误/APM 脱敏；完成敏感数据清单与数据流图 |
| **A-09** | 文件上传安全 | 已有扩展名/MIME/文件签名/10MB/单文件校验；未发现病毒/恶意文档扫描、DOCX zip 炸弹限制、解析隔离沙箱或上传专属限流 | 恶意 PDF/DOCX、压缩炸弹或畸形文件可能导致解析器资源耗尽或主机受影响 | 上传接入恶意软件扫描；限制解压后大小/嵌套/页数/解析时长；隔离解析/worker 资源限制；上传限流与安全告警 |
| **A-10** | 生产数据库 | 当前仅本地 embedded PostgreSQL；无自动备份、PITR、恢复演练、生产 TLS/受管实例、数据库最小权限账号与连接池容量方案；迁移只在本地脚本 | 数据丢失、数据库不可用、凭据过宽、单机故障、合规审计不通过 | 使用受管 PostgreSQL；强制 TLS；独立最小权限账号；磁盘/备份加密；定时备份与已验证恢复；连接池/超时/容量配置；生产迁移与回滚流程 |
| **A-11** | 生产密钥管理 | DeepSeek Key 和 `DATABASE_URL` 存在本地 `.env.local`；无密钥服务、轮换周期、环境隔离、访问审计 | 开发密钥泄露或误用于生产；离职/日志/主机泄露后无法受控轮换 | 生产使用密钥管理系统/平台 Secret；开发/测试/生产密钥分离；限制访问与审计；建立轮换与吊销流程；余额/欠费告警 |
| **A-12** | 可观测与安全审计 | 未见健康检查 endpoint、集中日志、监控告警、错误追踪、审计日志表；仅发现服务端 `console.error`；无 AI 费用上限 | 故障无法及时发现，无法追踪谁访问/删除简历，AI 账单或余额可能耗尽 | 健康/就绪检查；错误追踪与告警；结构化日志且不含敏感原文；登录、下载、删除、AI 调用审计；成本预算与余额/异常消耗告警 |
| **A-13** | 发布验证 | 生产构建通过（Build ID `381QbG1DD3um3yLubhh-P`），但浏览器全量回归在开发服务器完成；未验证生产模式运行、DB 不可用故障注入、AI 超时/429/402 故障路径演练 | 开发/生产行为差异、故障时数据一致性、恢复路径未验证 | 在生产等价 staging 执行完整构建→启动→浏览器/API 回归；执行 DB 断连、AI 超时/限流/余额不足故障注入；验证已有结果不被错误覆盖；恢复与回滚演练通过 |
| **A-14** | 招聘公平与合规 | 代码与提示词禁止敏感特征计分/淘汰，门槛和评分有证据约束；但无正式公平性/效度评估、人工复核流程、法律意见书或面向候选人的 AI 使用说明 | 即使无显式歧视字段，模型仍可能有间接偏差；招聘辅助结果可能被误用为自动淘汰依据 | 法务与招聘合规负责人签字；禁止自动淘汰的制度与产品控制；人工复核记录；对评分、JD 风险、建议做公平性抽检并留存结果；对用户披露 AI 辅助性质 |

### B. 建议上线前解决（强化项）

| 编号 | 领域 | 问题与建议 | 预期收益 |
|---|---|---|---|
| B-01 | 账号强认证 | 为招聘方/管理类账号增加 MFA（至少 TOTP），高风险操作前重新验证密码 | 降低账号被盗后的候选人数据泄露风险 |
| B-02 | 身份与反欺诈 | 招聘方注册目前无企业邮箱/公司主体认证；建议增加（至少人工/域名验证）与滥用举报入口 | 降低虚假招聘、批量滥用 AI 成本与品牌风险 |
| B-03 | 密码策略 | 当前只要求 8 字符；建议加入弱密码/泄露密码库检查、密码提示语，不强制过时复杂度规则 | 降低撞库成功率，改善账号安全 |
| B-04 | 会话运营 | 增加过期会话清理任务、并发会话上限/设备列表、“退出全部设备”、登录通知 | 减少陈旧会话与共享设备风险，便于用户自救 |
| B-05 | 管理与支持 | 目前无管理员角色、用户停用、内容投诉/删除审核、客服工单；建议最小权限管理后台并记录操作审计 | 支持真实运营与安全事件处置 |
| B-06 | 安全保证 | 增加 SAST/DAST、依赖/镜像/密钥扫描，渗透测试与 LLM 提示注入专项红队测试 | 在上线前发现 A 类之外的实际漏洞 |
| B-07 | 工程化测试 | 首轮验收脚本为临时脚本且已清理；项目未保留可持续回归的测试套件/CI 流水线；建议建立固定 E2E、API、评分与证据校验测试 | 防止后续迭代回归到 mock、漏权或数据丢失 |
| B-08 | 性能与容量 | 未做并发上传、长简历解析、AI 慢响应与数据库连接池压测；建议明确等待时间、超时、重试边界与容量指标 | 防止高峰期阻塞主站或重复 AI 计费 |
| B-09 | 弹性与备份演练 | A-10/A-13 覆盖基本备份与故障验证；建议继续定期做恢复演练、数据库主从/故障切换演练、事故复盘与 RTO/RPO 目标 | 确保故障时业务连续性与数据可恢复 |
| B-10 | AI 质量治理 | 建议建立固定评估集、模型/提示词版本记录、抽检机制、用户反馈闭环、漂移与偏差监控 | 长期保证证据质量、建议质量与公平性 |
| B-11 | 无障碍与跨浏览器 | 已做 Chrome 桌面/平板/手机布局验证；建议做键盘、屏幕阅读器、对比度、焦点管理与 Safari/Firefox/Edge 兼容性回归 | 扩大可用人群，降低浏览器差异风险 |
| B-12 | 日志与数据增长治理 | 关注 `resumes.file_bytes`、JSONB 大结果、过期会话与历史面试持续增长；建议存储监控、归档/清理策略与容量上限 | 避免数据库膨胀、备份窗口变长与成本失控 |
| B-13 | 事故响应与客服 | 建立漏洞/数据泄露响应预案、上传滥用处理、用户删除/投诉 SLA、模型/AI 服务商事故沟通机制 | 满足上线后真实运营与合规义务 |

### C. 可以上线后迭代（非首发阻断项）

| 编号 | 方向 | 后续迭代内容 |
|---|---|---|
| C-01 | 文档支持 | 扫描版 PDF OCR、旧版 `.doc`、图片简历、批量导入与批量导出 |
| C-02 | 面试形态 | 语音/视频面试、实时追问、多模态回答分析、人工面试官协作 |
| C-03 | 求职招聘市场 | 公开职位广场、主动投递/申请流程、站内消息、面试日程安排 |
| C-04 | 组织与权限 | 团队/企业工作区、管理员/审核员细分角色、SSO/SCIM、组织级订阅 |
| C-05 | 集成生态 | ATS/HRIS、日历/邮箱、第三方招聘渠道或人才库同步 |
| C-06 | 智能推荐 | 跨岗位/跨候选人智能推荐、人才池再发现、匹配度趋势与招聘漏斗分析 |
| C-07 | 多语言与内容 | 中英双语界面、多语言简历优化与面试训练 |
| C-08 | 商业化 | 套餐、计费、发票、用量报表与团队配额管理 |
| C-09 | 模型与成本 | 多模型路由、私有化/本地模型接入、缓存、成本优化与实验平台 |
| C-10 | 客户端 | 原生移动应用/PWA 离线能力、更多端侧交互优化 |

> 说明：C 类中的语音/视频、公开职位、主动投递等功能如果进入开发，必须同样经过隐私、同意、敏感数据和就业合规评估，不得绕过 A 类门槛直接上线。

---

## 6. DeepSeek 余额不足问题保留记录（不得以模拟结果替代）

### 6.1 问题记录

| 字段 | 记录 |
|---|---|
| 记录编号 | `AI-BLOCK-R-01`（继承第一轮验收报告 `R-01`，本轮对应 `A-01`） |
| 发生时间 | 2026-12-29（第一轮增量回归阶段） |
| 调用场景 | 招聘方“候选人 × 岗位”真实匹配，新结构要求 `gaps[].improvementSuggestion` 与 `verificationSuggestion` 同时输出 |
| 前置数据 | 增量回归阶段虚构候选人简历上传成功（201）；真实 JD 分析成功（201，3 项职责）；招聘方账号与岗位均正常 |
| 上游响应 | DeepSeek HTTP 402，错误码 `INSUFFICIENT_BALANCE`（账户余额不足） |
| 应用响应 | HTTP 503，`AI_INSUFFICIENT_BALANCE`，用户提示“AI 服务账户余额不足，暂时无法完成分析，请稍后重试或联系管理员” |
| 数据影响 | **未创建招聘方匹配记录**；没有伪造分数、证据或提升建议；候选人、岗位和简历数据仍正常 |
| 下游影响 | 招聘方新结构匹配的 API 写入、岗位/候选人结果页回读无真实成功样本；共享组件已在求职者侧通过同一 6 条真实建议验证 |
| 当前状态 | **未通过，保留为开放问题；等待恢复 DeepSeek 额度后补测** |
| 禁止处理方式 | 不得用模拟 JSON、编造分数、编造证据、跳过校验或“手工补一条数据”冒充真实调用通过 |

### 6.2 同一增量回归阶段已经真实成功且可保留的证据

- 增量回归阶段的求职者匹配真实成功：**63 分**、`moderate`，5 项优势、6 项能力差距、6 项待核实项；6 项差距均返回独立提升建议；59 条维度证据逐字存在于 JD/简历原文；独立复算一致。
- 同一阶段 JD 分析真实成功并保存：3 项岗位职责；招聘方候选人、岗位、简历页面可读取。以上证据均为增量回归生成，不是本次只读准备阶段新增的 AI 调用。
- 首轮真实服务成功记录仍有效：DOCX/PDF 深析、JD 分析、招聘方 3 组匹配（81/15/64）、简历优化 8 处对比、求职者匹配 79 分、完整 5 题模拟面试总结 49 分。

### 6.3 关闭该问题的验收动作

1. 充值或切换为余额充足的 DeepSeek 账户，并更新服务端环境变量后重启服务；不在前端配置 Key。
2. 用真实请求执行招聘方候选人 × 岗位匹配，确认 HTTP 201 且返回结构包含 `improvementSuggestion`。
3. 校验全部五维证据逐字存在、评分公式复算一致、分析 JSON 写入 `match_records`。
4. 打开招聘方匹配页和候选人详情，确认新匹配记录可见，“提升建议”在招聘方侧真实渲染；刷新后仍可回读。
5. 保存响应、数据库计数与截图证据，关闭 `A-01`；在此之前不得宣称“招聘方新匹配已端到端通过”。

---

## 7. 第二轮产品验收准备建议

### 7.1 本轮可以带入验收会的已确认事实

- 34 项功能的双端范围与实现属性已可核对：真实 AI、真实 DB、前端交互、本地解析、演示内容边界清楚。
- 20 个业务 API 均调用角色鉴权；已检查的主要资源查询均带 `owner_id` 约束；第一轮实测未发现跨账号/跨角色数据读取。
- API Key 在客户端源码与静态构建中均未发现；服务端错误脱敏已实现。
- 数据库真实落库、删除级联与空库状态有代码和第一轮实测证据。
- 真实 DeepSeek 成功记录与一次真实失败记录均保留，失败没有降级为模拟。
- 首轮构建与浏览器验收通过；本轮未改业务代码，故未重复消耗 AI 额度或触发代码回归。

### 7.2 建议的第二轮验收顺序

1. **确认验收范围**：产品/业务方确认 A/B/C 分类与各问题责任方，不接受“以演示或模拟结果补齐 A-01”。
2. **先关闭 A-01 的外部复测**：恢复 DeepSeek 余额，招聘方匹配与页面回读真实通过。
3. **关闭 A-02～A-05（应用安全基线）**：CSRF/origin、限流、账号生命周期、传输与安全响应头。
4. **关闭 A-06～A-08（隐私/数据最小化）**：隐私政策与授权、数据主体权利、敏感信息脱敏与留存策略。
5. **关闭 A-09（上传安全）与 A-10～A-12（数据库/密钥/可观测与审计）**。
6. **关闭 A-13～A-14（生产等价回归与招聘合规签字）**。
7. 对 B 类逐项给出上线前完成或可接受的风险决定；通过后重新签发上线评审结论。

### 7.3 当前验收建议

- **允许进入产品验收，但不允许进入生产发布。**
- 产品验收记录应标注：`A-01` 未关闭（DeepSeek 余额不足，招聘方新匹配真实调用待补测），其余安全、隐私、数据库与运维 A 类问题待整改。
- 在 A 类全部关闭并重新验证前，项目不得对外宣传为“可直接上线”“生产就绪”“合规认证通过”或“全链路最终验收全部通过”。

---

## 附录 A：核查证据与代码入口

| 证据 | 位置 |
|---|---|
| 数据库表、外键、唯一约束、级联定义 | [db/migrations/001_initial.sql](../db/migrations/001_initial.sql) |
| 数据库连接池、事务、数据库未配置异常 | [lib/server/db.ts](../lib/server/db.ts) |
| 注册校验、bcrypt、会话令牌与 Cookie 选项 | [lib/server/auth.ts](../lib/server/auth.ts) |
| API 鉴权与 401/403/503 错误映射 | [lib/server/http.ts](../lib/server/http.ts)、[lib/server/page-auth.ts](../lib/server/page-auth.ts) |
| 简历解析、文件签名/大小校验 | [lib/resume-parser/parse-resume.ts](../lib/resume-parser/parse-resume.ts)、[lib/server/resume-upload.ts](../lib/server/resume-upload.ts) |
| 简历、候选人写入与最新分析读取 | [lib/server/recruiter-data.ts](../lib/server/recruiter-data.ts)、[lib/server/seeker-data.ts](../lib/server/seeker-data.ts) |
| 岗位画像、JD 分析与重分析快照 | [lib/server/job-data.ts](../lib/server/job-data.ts) |
| 匹配记录和两种业务类型 | [lib/server/match-data.ts](../lib/server/match-data.ts)、[lib/server/seeker-data.ts](../lib/server/seeker-data.ts) |
| 面试会话、行锁与逐题追加 | [lib/server/interview-data.ts](../lib/server/interview-data.ts) |
| DeepSeek Key 读取、请求、错误脱敏 | [lib/server/deepseek.ts](../lib/server/deepseek.ts) |
| AI 提示词中的事实/敏感特征禁止规则与提升建议字段 | [lib/server/resume-ai.ts](../lib/server/resume-ai.ts)、[lib/server/jd-analysis.ts](../lib/server/jd-analysis.ts)、[lib/server/matching.ts](../lib/server/matching.ts)、[lib/server/resume-optimizer.ts](../lib/server/resume-optimizer.ts)、[lib/server/interview.ts](../lib/server/interview.ts) |
| 首页示意卡（唯一演示内容） | [app/page.tsx](../app/page.tsx) |
| 响应头/部署基线当前配置 | [next.config.ts](../next.config.ts)、[.env.example](../.env.example)、[.gitignore](../.gitignore) |
| 首轮验收结论与风险 | [第一轮验收报告](acceptance-report.md) |
| 项目运行、截图与功能说明 | [项目 README](../README.md) |

## 附录 B：本轮只读核查清单

- [x] 盘点全部页面、组件、API 路由和数据库表。
- [x] 逐项标注真实 AI、真实 DB、前端交互、本地解析、服务端规则、演示内容。
- [x] 核对注册、登录、退出、会话、角色与 owner 资源隔离。
- [x] 核对简历上传、原文/解析数据、分析结果、岗位信息、匹配记录、面试数据的保存与删除关系。
- [x] 检查 `.env.local` 变量名、`DEEPSEEK_API_KEY` 引用范围、客户端源码和客户端构建产物。
- [x] 检查当前数据库计数、构建产物、开发服务器响应头与运行状态。
- [x] 检查 CSRF、限流、安全响应头、账号找回、隐私/同意、数据导出/注销、审计、备份等上线前置项。
- [x] 保留 DeepSeek 402 余额不足导致的招聘方匹配测试失败，不填充模拟结果。
- [x] 本轮不新增功能、不重构、不修改已验收业务模块。
- [x] 按 A/B/C 形成正式问题清单与上线关闭标准。
- [ ] DeepSeek 额度恢复后的招聘方真实匹配复测（需外部条件）。
- [ ] A 类全部关闭并由项目负责人、技术负责人、产品/业务与法务签署上线批准（需后续评审）。
