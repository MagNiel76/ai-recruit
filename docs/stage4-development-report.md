# AI Recruit 第四阶段开发与验收报告

| 项目 | 内容 |
|---|---|
| 阶段 | 第四阶段：从技术原型打磨为可交付真实用户使用的 MVP |
| 完成日期 | 2026-12-29 |
| 最终生产构建 ID | `je2slV-POOH66jBwkQUUX`（Next.js 16.5.3，本机构建通过） |
| 自动化回归结果 | 单元 12/12、真实 API 11/11、真实浏览器 E2E 4/4，共 27 项全部通过 |
| 真实 AI 回归结果 | 2 个用例通过：九类功能全链路 13 次调用 + 求职者诊断 1 次，均真实调用 DeepSeek |
| 数据库最终状态 | 业务库与独立测试库均保留迁移 001–003，业务表记录全部为 0，无遗留测试账号 |
| 当前结论 | 本地开发环境可做内部演示与受控技术验证；配置真实 SMTP、运营主体/法律文本、HTTPS 域名与受管数据库后，可开展小范围邀请制真实用户内测；**尚未达到公开生产上线条件** |

> 本报告只记录真实执行的修改与测试结果。本机没有 Git，因此无法提供 `git diff`；改动清单依据文件系统修改时间、测试产物与数据库迁移记录整理。评分权重、状态计分、综合分公式、规则版本 `weighted-evidence-v1` 和既有业务规则均未改变。

## 1. 结论摘要

第四阶段没有推倒重建，而是在现有招聘方/求职者双端工作台上完成了以下交付：

1. **新用户不再迷路**：双端工作台首页加入按真实数据计算完成状态的流程清单、动态“下一步”主按钮、空状态与下一步衔接；导航顺序、角色意图预选、匹配分单位、错误文案和无障碍表单结构得到修复。
2. **补齐求职者侧“上传 → AI 诊断”缺口**：新增求职者自己的 AI 简历诊断页面与 API，复用既有深析引擎和严格原文证据校验，支持历史版本与逐条删除，不改变评分规则。
3. **AI 调用可观测、可估算、可追踪**：10 类 AI 功能统一接入尝试级遥测（迁移 `002`），记录 Token、估算费用、价格版本、延迟、状态与错误码；新增个人用量页、用量 API 与运维汇总/告警脚本；不保存简历、提示词或回答原文。
4. **AI 稳定性保护**：对校验失败或可恢复的上游 5xx 错误最多自动重试一次，不重试余额不足、鉴权、限流、超时、截断或网络错误；不合格输出仍然不会保存。
5. **建立真实产品信任基础设施**：邮箱验证、密码找回、一次性令牌、重发撤销旧链接、重置后撤销全部会话；版本化用户协议、隐私政策、AI 数据处理授权、同意记录与撤回入口；未同意或未验证时在调用 AI 前明确阻止（迁移 `003`）。
6. **测试与交付工程化**：新增离线单元测试、独立测试库真实 API 测试、本地 SMTP 协议接收器、复用本机 Chrome 的浏览器 E2E、显式真实 AI 测试；README、审查计划和 7 张真实界面截图完成更新。

**仍未关闭的外部事项**：业务环境尚未配置真实 SMTP、运营主体/法务信息、`APP_ORIGIN`、正式域名、HTTPS 与受管 PostgreSQL；生产环境默认强制邮箱验证，当前未配置 SMTP 时 AI 功能会按设计 fail-closed。公开生产前也仍需完成一批安全加固（见第 5 节）。

## 2. 已完成功能

### 2.1 第一批：流程、体验、测试基线

- 新增共享 `WorkflowChecklist` 与 `NextStepPanel`，用于双端首页进度清单和工具完成后的下一步引导。
- 招聘方首页：4 步流程清单（创建岗位 → 导入简历 → AI 深析 → 人岗匹配）、动态主按钮、流程顺序与导航一致的文案；去掉“真实数据库”等开发语境标记与“发布岗位”等不准确措辞。
- 求职者首页：5 步流程清单（上传简历 → AI 诊断 → 匹配 → 优化 → 模拟面试）、无简历时优先引导上传、有简历时引导 AI 诊断、新增工具卡。
- 求职者新增 `/job-seekers/resume-analysis` 页面与 API：AI 简历诊断、历史版本切换、逐条删除；上传成功后直接提供“开始 AI 诊断”入口；首页“AI 简历诊断”导航。
- 简历优化结果：明确标注“建议尚未写入或替换原简历”；新增复制单段、复制全部、下载 Markdown；完成后给出匹配/面试下一步。
- 匹配结果：完成后可把当前简历 ID、目标岗位名称与岗位描述带入新模拟面试表单，避免重复粘贴。
- 招聘方候选人详情页顶部新增“查看 AI 深析历史 / 开始 AI 深析”锚点入口。
- 修复求职者匹配/优化页嵌套 `<label>` 与认证页 `main-content` 跳过链接目标；错误提示去掉“开发服务器”“本地服务”等开发术语。
- 角色意图保留：首页、页头、页脚求职/招聘入口改为携带 `next` 的登录入口；注册页按意图预选角色并提示身份不可自行更改。
- 匹配分单位统一为 0–100 的“分”，权重仍为 `%`；首页示意改“92 分”。
- 导航顺序调整：求职者“工作台 → 我的简历 → AI 简历诊断 → 智能岗位匹配 → AI 简历优化 → AI 面试模拟 → 账号与资料”；招聘方“工作台 → 岗位管理 → 导入简历 → 候选人管理 → 简历库 → 人岗匹配 → 账号与资料”。
- 账号菜单加入“AI 用量与费用”；工作台在需要邮箱验证或缺少 AI 授权时显示提示横幅。
- 其他文案边界：首页去除夸大承诺，明确不提供公开职位广场、在线投递、双方联系或语音面试；面试描述为 5 道文字问答。

### 2.2 第二批：AI 遥测、费用、告警与安全重试

- 迁移 `002_ai_usage_observability.sql` 新增 `ai_usage_events`：owner、request ID、尝试序号、功能、模型、状态、错误码、Token、是否有 usage、估算费用、币种、价格版本、计费时段、耗时、`finish_reason`、时间；不保存业务原文。
- 新增 `lib/ai/features.ts`（10 类功能标签与状态元数据）与 `lib/server/ai-pricing.ts`（DeepSeek 官方公开价默认表，按北京时间工作日 09–12、14–18 高峰计价，区分缓存命中/未命中输入与输出，可用 `DEEPSEEK_PRICING_JSON` / `DEEPSEEK_PRICING_VERSION` 覆盖）。
- 新增 `lib/server/ai-telemetry.ts`：基于 AsyncLocalStorage 的尝试级捕获；成功/失败都记录；记录失败不影响业务；最多一次安全重试，每次尝试独立记录和计费，重试仍传播请求取消信号。
- 10 个 AI 路由全部接入遥测与授权门禁：招聘方简历深析、求职者简历诊断、JD 新建分析、JD 重分析、招聘方匹配、求职者简历优化、求职者岗位匹配、面试出题、面试逐题回答、面试总结。
- 新增 `/account/usage` 页面、`GET /api/account/ai-usage` 与个人用量仪表盘：调用次数、成功率、Token、估算费用、按功能统计、最近尝试与价格说明。
- 新增 `scripts/ai-usage-report.mjs` / `pnpm ai:usage`：全局汇总、按功能统计、可配置时间窗与告警阈值，超过阈值返回非零退出码；已修复空字符串环境变量导致阈值被 0 覆盖的问题。
- 重试规则：仅 `INVALID_OUTPUT`、上游 `INVALID_RESPONSE`、`SERVER_ERROR`（HTTP 500/502/503/504/529）可重试一次；余额不足、401/403/429、输入错误、输出截断、超时、取消、网络错误、保存失败不重试。

### 2.3 第三批：邮箱验证、密码找回、法律文本与授权

- 迁移 `003_account_trust_and_consent.sql`：
  - `users.email_verified_at`（可空，不对旧用户回填虚假验证时间）；
  - `auth_tokens`（验证邮箱/重置密码，仅保存令牌 SHA-256，带过期、消费、撤销与部分唯一活动令牌索引）；
  - `user_consents`（协议、隐私、AI 处理，版本、同意与撤回时间）。
- 新增服务端模块：`email.ts`（nodemailer 发送与错误分类）、`account-trust.ts`（令牌签发、撤销、消费、邮箱验证、密码找回/重置）、`consent.ts`（同意状态、授予、撤回、是否强制验证）、`ai-access.ts`（AI 授权与生产邮箱验证门禁）、`email-http.ts`。
- 令牌策略：32 字节随机令牌，数据库只存哈希；邮箱验证 24 小时、密码重置 30 分钟、一次性原子消费；重发验证撤销旧验证链接，找回密码撤销旧重置链接；重置密码成功后在事务中更新密码、消费令牌并删除该账号全部会话、撤销其他重置令牌。
- 新增 API：邮箱验证重发/确认、忘记密码、重置密码、同意（补同意）与撤回 AI 授权；忘记密码使用通用响应，不枚举邮箱是否存在；重置后不自动登录；全部带同源校验与限流。
- 注册必须同意当前版本用户协议、隐私政策与 AI 数据处理授权，同意版本与时间写入 `user_consents`；旧账号在账号页补同意后才恢复 AI 资格。
- 所有 AI API 在调用前检查当前版本 AI 授权；生产环境还检查邮箱验证。缺失时返回 403 `AI_CONSENT_REQUIRED` / `EMAIL_VERIFICATION_REQUIRED`，不调用模型、不扣减额度。
- 邮件行为：`EMAIL_VERIFICATION_ENFORCED` 未设置时默认生产 `true`、开发 `false`，显式值优先；未配置 SMTP 时注册仍可成功但不伪造“已发送”，忘记密码/重发验证返回 503 `EMAIL_SERVICE_UNAVAILABLE` / `EMAIL_SEND_FAILED`。
- 法律文本：新增版本化内测草案（用户协议、隐私政策、AI 数据处理授权），运营方/联系邮箱从 `LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL` 读取，未配置时页面显示“运营方信息待补充”；新增 `/legal/terms`、`/legal/privacy`、`/legal/ai-processing` 与页脚链接。
- 认证页面：登录页增加“忘记密码？”；注册页增加协议与 AI 授权勾选（客户端未勾选先阻止并提示，服务端仍强制校验）；新增 `/verify-email`、`/forgot-password`、`/reset-password` 页面（验证页通过按钮确认，不在 GET 自动消费令牌）。
- 账号页新增“邮箱验证与隐私/AI 授权”面板：验证状态、重发验证、三项授权状态、补同意、撤回 AI 授权；撤回后 `router.refresh()` 更新当前会话状态。

### 2.4 第四批：最终验证、构建与交付

- 重新执行 `pnpm typecheck`、`pnpm build` 与完整确定性回归 `pnpm test:ci`，全部通过。
- 真实 DeepSeek 全链路回归（`pnpm test:live-ai`）通过，见第 4.2 节。
- 生产模式检查：页面路由、受保护页面跳转、CSP/HSTS 等安全响应头、未同意注册 400、未配置 SMTP 时找回密码 503、未登录用量 API 401 均验证通过。
- 更新 README、审查与计划文档、`.env.example`，产出本报告与 7 张真实界面截图。

## 3. 修改与新增文件

以下按功能分组列出主要文件；不含 `node_modules`、`.next*`、`.data`、测试产物等自动生成/依赖目录。部分既有文件仅修改了文案、类型、错误处理或路由接入遥测，核心业务逻辑与评分规则未改。

### 3.1 页面与布局

- 新增：`app/account/usage/page.tsx`、`app/verify-email/page.tsx`、`app/forgot-password/page.tsx`、`app/reset-password/page.tsx`、`app/job-seekers/resume-analysis/page.tsx`、`app/legal/layout.tsx`、`app/legal/terms/page.tsx`、`app/legal/privacy/page.tsx`、`app/legal/ai-processing/page.tsx`。
- 修改：`app/page.tsx`、`app/account/page.tsx`、`app/login/page.tsx`、`app/register/page.tsx`、`app/job-seekers/page.tsx`、`app/job-seekers/layout.tsx`、`app/job-seekers/resume/page.tsx`、`app/job-seekers/resume-optimizer/page.tsx`、`app/job-seekers/jobs/page.tsx`、`app/job-seekers/interview/page.tsx`、`app/recruiters/page.tsx`、`app/recruiters/layout.tsx`、`app/recruiters/candidates/page.tsx`、`app/recruiters/candidates/[id]/page.tsx`、`app/recruiters/jobs/page.tsx`、`app/recruiters/matching/page.tsx`、`app/recruiters/resume-parser/page.tsx`、`app/recruiters/resumes/page.tsx`。

### 3.2 API 路由

- 新增：`app/api/account/ai-usage/route.ts`、`app/api/auth/consents/route.ts`、`app/api/auth/consents/ai-processing/route.ts`、`app/api/auth/email/verification/resend/route.ts`、`app/api/auth/email/verification/confirm/route.ts`、`app/api/auth/password/forgot/route.ts`、`app/api/auth/password/reset/route.ts`、`app/api/job-seekers/resume-deep-analysis/route.ts`、`app/api/job-seekers/resumes/[id]/deep-analyses/route.ts`、`app/api/job-seekers/resumes/[id]/deep-analyses/[analysisId]/route.ts`。
- 修改（遥测/AI 授权/错误处理/资料与账号）：`app/api/auth/account/route.ts`、`app/api/auth/login/route.ts`、`app/api/auth/logout/route.ts`、`app/api/auth/me/route.ts`、`app/api/auth/password/route.ts`、`app/api/auth/profile/route.ts`、`app/api/auth/register/route.ts`、招聘方与求职者的简历/JD/匹配/优化/面试相关路由（`app/api/recruiters/**`、`app/api/job-seekers/**`）。

### 3.3 组件

- 新增：`components/workbench/workflow-checklist.tsx`、`components/workbench/next-step-panel.tsx`、`components/account/account-trust-panel.tsx`、`components/account/ai-usage-dashboard.tsx`、`components/auth/public-action-shell.tsx`、`components/auth/email-verification-panel.tsx`、`components/auth/forgot-password-form.tsx`、`components/auth/reset-password-form.tsx`、`components/legal/legal-document-view.tsx`。
- 修改：`components/workbench/resume-ai-analysis.tsx`（候选人与求职者共用深析组件）、`seeker-resume-workspace.tsx`、`seeker-resume-optimizer-workspace.tsx`、`seeker-jobs-workspace.tsx`、`seeker-interview-workspace.tsx`、`seeker-resume-upload.tsx`、`recruiter-jobs-workspace.tsx`、`recruiter-matching-workspace.tsx`、`recruiter-candidates-board.tsx`、`candidate-detail-toolbar.tsx`、`resume-parser-workspace.tsx`、`shell.tsx`、`ui.tsx`、`components/auth/auth-form.tsx`、`components/account/account-settings.tsx`、`components/site-header.tsx`、`components/site-footer.tsx`、`components/icons.tsx`。

### 3.4 服务端与共享库

- 新增：`lib/ai/features.ts`、`lib/legal/versions.ts`、`lib/legal/documents.ts`、`lib/seeker/handoff.ts`、`lib/server/ai-pricing.ts`、`lib/server/ai-telemetry.ts`、`lib/server/ai-usage-data.ts`、`lib/server/account-trust.ts`、`lib/server/consent.ts`、`lib/server/ai-access.ts`、`lib/server/email.ts`、`lib/server/email-http.ts`、`lib/server/resume-ai-http.ts`、`lib/server/ai-http.ts`。
- 修改：`lib/server/deepseek.ts`（用量捕获，仍为非流式 `stream:false` 完整 JSON 响应）、`lib/server/auth.ts`、`lib/auth/types.ts`、`lib/server/dashboard-data.ts`、`lib/server/seeker-data.ts`、`lib/server/resume-ai.ts`、`lib/server/request-security.ts`、`lib/server/http.ts`、`lib/server/db.ts`、`lib/server/page-auth.ts`、`lib/server/job-data.ts`、`lib/server/match-data.ts`、`lib/server/interview.ts`、`lib/server/interview-data.ts`、`lib/server/interview-http.ts`、`lib/server/jd-analysis.ts`、`lib/server/recruiter-data.ts`、`lib/server/matching.ts`、`lib/server/evidence.ts`、`lib/server/resume-optimizer.ts`、`lib/server/resume-upload.ts`、以及 `lib/jd/types.ts`、`lib/matching/types.ts`、`lib/recruiters/types.ts`、`lib/resume-ai/types.ts`、`lib/seeker/types.ts`、`lib/seeker-ai/types.ts`。

### 3.5 数据库、配置与依赖

- 新增迁移：`db/migrations/002_ai_usage_observability.sql`、`db/migrations/003_account_trust_and_consent.sql`；`001_initial.sql` 为既有迁移。
- 修改配置：`.env.example`（SMTP、法律主体、`EMAIL_VERIFICATION_ENFORCED`、`APP_ORIGIN` 生产必须、AI 重试/价格/告警、`TEST_DATABASE_URL` 等说明）、`.gitignore`、`next.config.ts`（`NEXT_DIST_DIR` 支持独立测试构建目录）、`package.json`（测试、测试数据库、`ai:usage` 脚本与依赖）、`pnpm-lock.yaml`、`pnpm-workspace.yaml`。
- 依赖：`nodemailer@11.4.1`（运行时）；`playwright-core@1.66.1`、`@types/nodemailer@8.0.2`、`tsx@4.23.16`（开发/测试）。
- `.env.local` 仅追加了 `TEST_DATABASE_URL`（值不在文档中记录）；没有把测试 SMTP 配置写入业务环境。

### 3.6 测试、脚本与素材

- 新增测试：`tests/helpers/api.ts`、`tests/helpers/mail.ts`、`tests/unit/evidence-scoring.test.ts`、`tests/unit/ai-pricing.test.ts`、`tests/unit/ai-telemetry.test.ts`、`tests/unit/email-policy.test.ts`、`tests/api/foundation.test.ts`、`tests/api/email-consent.test.ts`、`tests/e2e/first-run.test.ts`、`tests/live-ai/seeker-diagnosis.test.ts`、`tests/live-ai/end-to-end-observability.test.ts`。
- 新增素材：`tests/fixtures/seeker_resume.docx`、`tests/fixtures/recruiter_resume.pdf`、`tests/fixtures/invalid.pdf`（均为虚构测试材料）。
- 新增脚本：`scripts/test-unit.mjs`、`scripts/test-db.mjs`、`scripts/test-with-server.mjs`、`scripts/test-smtp.mjs`、`scripts/ai-usage-report.mjs`；修改 `scripts/db-migrate.mjs`（允许测试库覆盖 `DATABASE_URL`）。
- 测试服务副作用修复：`scripts/test-with-server.mjs` 在结束时恢复 `next-env.d.ts` 与 `tsconfig.json`，避免 `.next-test` 类型污染开发服务器；本轮结束后两个文件已确认指向 `.next/dev`。

### 3.7 文档与截图

- 新增：`docs/stage4-review-and-plan.md`、`docs/stage4-development-report.md`（本报告）。
- 新增截图：`docs/stage4-previews/stage4-account-trust.png`、`stage4-ai-usage-empty.png`、`stage4-legal-privacy.png`、`stage4-mobile-navigation.png`、`stage4-recruiter-onboarding.png`、`stage4-register-consent.png`、`stage4-seeker-ai-diagnosis.png`（均来自本地真实页面；截图账号均为临时虚构账号并已注销）。
- 修改：`README.md`。

## 4. 真实验证结果

### 4.1 自动化回归

| 检查 | 命令/日志 | 结果 |
|---|---|---|
| TypeScript 类型检查 | `pnpm typecheck`（最终代码，测试后执行） | 通过，退出码 0 |
| 离线单元测试 | `pnpm test`；`test-results/stage4-unit.log`、`stage4-final-ci.log` | **12 通过 / 0 失败** |
| 真实 API 集成 | `pnpm test:api`；独立测试库 + 本地 SMTP 接收器；`test-results/stage4-api-full.log` | **11 通过 / 0 失败** |
| 真实浏览器 E2E | `pnpm test:e2e`；本机无头 Chrome + 独立测试服务；`test-results/stage4-e2e-full.log` | **4 通过 / 0 失败** |
| 最终统一回归 | `pnpm test:ci`；`test-results/stage4-final-ci.log` | **27 项全部通过，退出码 0** |
| 最终生产构建 | `pnpm build`；`test-results/stage4-final-build.log` | 通过，Build ID `je2slV-POOH66jBwkQUUX` |

覆盖内容：

- 单元测试：证据归一化与五维评分规则复算（固定权重/状态计分/不适用项不再改变）；DeepSeek 分时计价与费用估算；成功调用 Token/费用/延迟记录；`INVALID_OUTPUT` 最多重试一次并记录两次尝试；余额不足与输出截断不重试；可恢复 503 重试一次；生产默认强制邮箱验证与显式覆盖。
- API 测试：验证邮件重发撤销旧链接、只有新令牌可完成验证；密码找回一次性令牌、重置后撤销旧密码与全部会话；未同意注册 400；撤回 AI 授权阻止 AI 调用；公共页与安全头；同源写请求拒绝无来源/跨站请求；注册/角色/资料真实数据库流程；改密保留当前会话并撤销其他会话；真实 DOCX/PDF 上传与无效文件拒绝；下载与深析历史的角色/归属隔离；注销要求正确密码并级联清理。
- 浏览器 E2E：按招聘方意图进入注册并看到流程引导；求职者无简历 → 上传 → 动态 CTA → AI 诊断入口；邮箱验证页面确认、账号信任面板显示已验证/已同意；忘记密码 → 重置 → 新密码登录；流程中无未捕获异常或控制台错误；移动端无横向溢出。

### 4.2 真实 DeepSeek 回归

执行命令：`pnpm test:live-ai`，日志 `test-results/stage4-live-ai-full.log`，测试服务使用独立测试库与随机测试账号，结束后清理。**2 个用例通过 / 0 失败**：

1. `end-to-end-observability`（约 84.8 秒）：
   - 招聘方 4 次调用：简历深析 1、JD 分析 1、JD 重分析 1、招聘方匹配 1；
   - 求职者 9 次调用：简历优化 1、岗位匹配 1、面试出题 1、逐题回答 5、面试总结 1；
   - 合计 13 次真实 API 调用，覆盖 9 个功能标签；个人用量 API 返回招聘方 `calls=4 / successfulCalls=4`、求职者 `calls=9 / successfulCalls=9`，费用均大于 0；
   - 招聘方 Token **18,913**、估算费用 **¥0.0983452**；求职者 Token **21,315**、估算费用 **¥0.087002**。
2. `seeker-diagnosis`（约 30.3 秒）：真实求职者简历深析，`record=9cba8edc-8d54-460b-985b-25e96b6114bd`，模型 `deepseek-flash`，Token **6,520**；校验结构、持久化历史、单条删除，并验证删除业务历史后遥测用量记录仍保留。

说明：费用为按 DeepSeek 官方公开单价和北京时间时段估算，不是 DeepSeek 实际账单；不含中国法定节假日日历。`ai_usage_events` 记录上游每次尝试，因此调用计数与上游尝试数可能因安全重试而不同；本轮 13 次业务调用在测试中没有留下未解决的失败状态。

### 4.3 生产构建与安全验证

- 最终 `pnpm build` 成功：Next.js 16.5.3，全部页面与 API 进入构建产物（包括 `/account/usage`、6 个新 auth API、`/api/account/ai-usage`、`/verify-email`、`/forgot-password`、`/reset-password`、三个 `/legal/*` 页面、`/job-seekers/resume-analysis` 与 seeker 深析 API）。
- 最终生产模式本机冒烟（`pnpm start`，127.0.0.1:3000）：
  - `/`、`/login`、`/register`、`/forgot-password`、`/verify-email`、`/reset-password`、`/legal/terms`、`/legal/privacy`、`/legal/ai-processing` 均返回 200；
  - `/account`、`/account/usage` 未登录返回 307 → `/login`；
  - 无同意注册返回 400 `INVALID_INPUT`；
  - SMTP 未配置时忘记密码返回 503 `EMAIL_SERVICE_UNAVAILABLE`；
  - 未登录用量 API 返回 401；
  - 安全头：生产 CSP 含 `frame-ancestors 'none'` 且不含 `unsafe-eval` / `ws:`；HSTS `max-age=31536000; includeSubDomains`；`X-Content-Type-Options: nosniff`；`X-Frame-Options: DENY`；`Cross-Origin-Opener-Policy: same-origin`；`X-Powered-By` 已隐藏。
- 在此前构建（`Aw4gkx52JrKV-R7YWUTjv`，其后只改了测试/文档/脚本配置，未改页面与 API 代码）上完成过真实 Chrome 严格 CSP 冒烟：登录页水合、忘记密码页、法律页、注册页按意图预选招聘方、未勾选协议时客户端阻止、两个授权复选框存在、无 console/page error。最终构建的 HTTP 冒烟与构建通过，但未在最终构建上重跑完整浏览器冒烟。
- 生产环境默认强制邮箱验证；当前业务 `.env.local` 没有 SMTP 配置，因此生产模式下新用户注册后需先完成邮箱验证才能使用 AI，且验证邮件暂时无法发送。这是明确的 fail-closed 行为，不是模拟成功。

### 4.4 数据库与清理

最终以脚本只读核对（网络、密钥、连接串值未输出）：

- 业务库 `ai_recruit`：`001_initial.sql`、`002_ai_usage_observability.sql`、`003_account_trust_and_consent.sql`；`users`、`sessions`、`resumes`、`candidates`、`jobs`、`ai_analyses`、`match_records`、`interview_sessions`、`ai_usage_events`、`auth_tokens`、`user_consents` 计数全部为 **0**。
- 独立测试库 `ai_recruit_test`：同样保留 001–003，上述业务表计数全部为 **0**。
- 无 `stage4.%` / `qa+%` 遗留账号。
- 未执行数据库重置、清空或删除；`.data/postgres` 保留。
- 临时素材 `.platform-check/` 与临时 Chrome 配置目录已清理；`tests/fixtures/` 为正式测试资产，保留。`test-results/` 为测试日志与测试邮件抓取证据（已加入 `.gitignore`），保留用于复核。

### 4.5 过程失败与修正记录

- `pnpm test:ci` 首次重跑失败：原脚本嵌套调用 `pnpm`，而该环境 PATH 只有内置 Node、没有全局 `pnpm`，报 `'pnpm' is not recognized`。这是测试脚本问题，不是产品失败；已将 `test:ci` 改为 `node scripts/test-unit.mjs && node scripts/test-with-server.mjs api && node scripts/test-with-server.mjs e2e`，重跑 27 项全部通过。
- 测试服务器一度把 `next-env.d.ts` / `tsconfig.json` 指向 `.next-test`，与开发服务器 `.next` 类型冲突导致 `typecheck` 报错；已恢复两文件，并给测试运行器加入快照/结束还原逻辑。最终 typecheck 通过，文件确认指向 `.next/dev`。
- 预览截图一次失败：浏览器处于已登录状态时访问 `/register` 被重定向，未找到“创建你的 AI Recruit 账号”标题；改用未登录上下文重拍成功，属于脚本会话状态问题，不是产品错误。
- 临时 Chrome 配置目录首次删除时被占用，确认无相关测试 Chrome 进程占用后已删除成功。
- 一次 API 测试日志提示“1 个本次测试账号未删除（可能已被测试主动注销）”，经数据库核对为注销测试主动删除的账号，不是遗留数据。

## 5. 尚未解决问题

### 5.1 公开生产上线前必须解决

**外部信息/配置（需要用户提供）**

- 真实 SMTP 服务商、账号、密码/应用专用密码、发件地址、端口/TLS 配置，以及发件域名 DNS（SPF、DKIM、DMARC）。
- 正式运营主体全称、联系邮箱、联系地址、适用司法辖区、生效日期与最终隐私政策/用户协议/AI 授权文本，并完成法务审核。
- 正式域名、HTTPS 证书、部署服务器/容器平台、受管 PostgreSQL、备份与恢复方案、密钥托管。
- DeepSeek 预算、余额监控与告警接收方式；费用超限时的处理策略。
- 反向代理/网关配置：必须由可信代理覆盖 `x-forwarded-for`、`Host`、协议头，不能直接信任客户端自报。

**安全与运行加固（代码/基础设施）**

- 代理头与同源/来源信任边界统一治理（`TRUST_PROXY_HEADERS` 目前未实现，避免伪造来源/限流桶）。
- 上传与 JSON 请求体硬上限、DOCX zip-bomb 与解析资源隔离、病毒扫描/内容安全；当前仅做文件大小、类型与基础解析校验，无沙箱。
- 并发 AI 调用幂等键与重复计费控制；当前同一用户并发提交可能产生多次真实调用与费用。
- 严格 UUID 校验、登录不存在账号的时间差、修改密码时当前会话令牌轮换、旧写接口限流覆盖、分布式限流（当前为单进程内存窗口）。
- 无 MFA、验证码、登录失败锁定、管理员后台、持久化安全审计、异常登录通知、数据导出工作台。
- 无自动备份与恢复演练、访问审计、密钥轮换、生产级日志采集/错误追踪、成本硬上限/配额。
- 未做压力测试、渗透测试、灾备演练与公网环境验证。
- 隐私合规仍缺：正式文本与法务审核、跨境/敏感个人信息/未成年人/招聘歧视/保留期限的具体制度、数据保留策略、数据主体请求处理流程、审计日志。
- 公平性：敏感特征禁止写入提示词与校验，但无成体系的公平性、效度或法律合规审计，不能替代人工审查。

### 5.2 已知功能与体验待办

- 岗位 JD 编辑、历史完整分页/增量加载、进行中面试显式放弃接口、路由级 loading/error/not-found 页面未实现。
- 移动抽屉焦点圈定、历史删除按钮触控面积、低对比小字统一调整未完整处理。
- 输出结构校验失败/上游瞬时错误最多重试一次，但无退避队列、无配额/费用硬上限；重试可能增加 Token 成本。
- AI 输出仍是概率性内容，证据校验只能证明引文来自原文，不能证明推论合理；关键招聘决策需人工复核。
- 匹配为固定启发式规则，不是统计校准的预测模型；未用真实录用结果验证预测效度。
- 无公开职位广场、在线投递、站内消息、面试日程、组织多成员/权限细分、定时任务、第三方登录、批量导出；岗位数据为账号内数据。
- 简历优化建议尚未写入或替换原简历，需要用户自行复制/下载后处理。

### 5.3 测试与工程待办

- 本机没有 Git，当前无法用 `git diff` 审计改动；未配置远程仓库提交与代码评审流程。
- 没有独立 CI 流水线、容器化部署或自动化发布；`test:ci` 为本地脚本。
- 真实外部 SMTP 未验证，本轮仅通过本地 SMTP 协议接收器验证；需用户配置真实邮箱后做一次真实收件/链接跳转验收。
- 生产严格 CSP 浏览器冒烟在先前构建完成，最终构建仅完成 HTTP 冒烟与构建；上线前建议在最终产物上补一次完整浏览器与 E2E 回归。
- 真实 AI 测试需付费 Key，不在 `test:ci` 中默认执行；更换模型/价格/网络环境后应重新运行 `pnpm test:live-ai` 并核对账单。
- 测试运行会改写开发构建目录相关配置文件，已加入快照恢复；如测试被强杀且未触发 finally，仍需人工确认 `next-env.d.ts` / `tsconfig.json` 是否指向 `.next/dev`。

## 6. 需要用户手动配置的事项

以下均不包含在本次自动修改范围（除 `TEST_DATABASE_URL` 已追加到本地环境用于测试外），需用户自行准备并在真实环境填写；不要把密钥、密码、Cookie 写入报告或截图。

| 事项 | 环境变量/操作 | 说明 |
|---|---|---|
| 发件 SMTP | `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_REQUIRE_TLS`、`SMTP_USER`、`SMTP_PASSWORD`、`MAIL_FROM` | 建议用受管邮件服务与已验证发件域名；配置后实际收一封验证邮件/找回邮件并点击链接测试 |
| 发件域名信誉 | DNS 中添加 SPF、DKIM、DMARC | 由邮件服务商/域名管理员提供记录，降低进入垃圾箱概率 |
| 对外规范 Origin | `APP_ORIGIN`（生产必须） | 应填写正式 HTTPS 域名，如 `https://app.example.com`；用于写请求来源校验与邮件链接 |
| 运营主体与联系邮箱 | `LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL` | 未配置时法律页显示“运营方信息待补充”；正式公开前需填真实主体与联系邮箱 |
| 法律文本审核 | 审核并替换 `lib/legal/documents.ts` 内测草案 | 用户协议、隐私政策、AI 数据处理授权当前版本为 `2026-12-29`，不能替代法务意见 |
| 邮箱验证策略 | `EMAIL_VERIFICATION_ENFORCED` | 生产默认 `true`；建议保持强制，开发可设 `false`；显式设置优先 |
| 生产域名/证书/服务器 | DNS、HTTPS 证书、部署环境、受管 PostgreSQL | 不要用本地 embedded PostgreSQL 作为生产数据库 |
| 备份与恢复 | 数据库自动备份、加密、恢复演练、保留周期 | 账号注销只删除当前数据库记录，历史备份按保留政策处理 |
| 反向代理/网关 | 覆盖 `X-Forwarded-For`、`Host`、协议头 | 当前限流与同源依赖请求头，生产必须由可信代理规范 |
| DeepSeek 预算/告警 | 设置 DeepSeek 账户预算/余额告警；按需设置 `AI_ALERT_WINDOW_HOURS`、`AI_ALERT_MIN_ATTEMPTS`、`AI_ALERT_FAILURE_RATE`、`AI_ALERT_COST_CNY`；接入 `pnpm ai:usage` | 默认告警窗口 24 小时、最少 5 次尝试、失败率 25%；费用阈值默认未设置（`null`） |
| 费用单价核对 | `DEEPSEEK_PRICING_JSON`、`DEEPSEEK_PRICING_VERSION`（可选） | 按实际模型/官方最新价核对，当前估算不等于账单 |
| 测试数据库 | `TEST_DATABASE_URL`（已在本机 `.env.local` 配置） | 正式环境如需跑测试应配置独立测试库；脚本强制库名含 `test` 且不同于业务库 |

当前本地 `.env.local` **没有**配置 SMTP、法务主体、`APP_ORIGIN`；开发模式默认不强制邮箱验证，所以本地可演示注册与 AI；生产模式默认强制验证，未配置 SMTP 时 AI 会按设计被阻止。测试环境曾通过运行器注入临时 SMTP 配置，未写入业务 `.env.local`。

## 7. 小范围真实用户内测条件

**当前可以直接做的：**

- 在本地受控环境演示双端工作台、求职者 AI 诊断、简历优化/匹配/文字面试、招聘方 JD/候选人/匹配、AI 用量页、法律页、注册授权与账号信任面板。
- 使用受控测试账号做技术验证；测试结束后按账号注销或测试库策略清理。
- 在没有真实外部 SMTP 时，可以演示注册与授权流程，但邮箱验证/忘记密码必须按界面提示视为“邮件服务未配置”，不能承诺用户收到邮件。

**开展真实用户邀请制小范围内测前，至少需要：**

1. 配置真实 SMTP 并实际发送到可收件邮箱，验证邮件链接可打开、可确认、重发与找回密码完整可用；配置 `APP_ORIGIN` 为正式 HTTPS 域名。
2. 填写 `LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL`，由负责人/法务确认用户协议、隐私政策、AI 数据处理授权最终文本，并明确简历会发送至 DeepSeek 官方 API、跨境传输与数据保留规则。
3. 部署到受管服务器与受管 PostgreSQL（非 embedded）、启用 HTTPS、可信反向代理覆盖请求头、数据库备份与恢复演练、访问控制与密钥托管。
4. 设置 DeepSeek 预算/余额与 `pnpm ai:usage` 告警；最好有费用硬上限或人工额度控制，避免真实用户并发调用造成意外费用。
5. 在最终生产构建上复跑完整 `pnpm test:ci`、真实 AI 回归与浏览器冒烟；确认生产 `EMAIL_VERIFICATION_ENFORCED` 与 SMTP 配置有效。
6. 至少完成代理头治理、上传/请求体硬上限与基本审计/监控；若仍保留第 5 节高危项（如 DOCX 解析隔离、并发重复计费），建议仅限内部小范围邀请、人工监督与人工复核，不开放公开注册。

**结论**：第四阶段把“能用”推进到了“有引导、有诊断、有信任入口、有可观测性与可重复验证”的 MVP 状态；但公开生产就绪仍取决于第 5 节的配置与安全加固，不能把功能测试通过等同于合规或安全审计通过。

## 8. 截图索引

截图位于 `docs/stage4-previews/`（本机真实页面，临时虚构账号，截图后已注销）：

招聘方新用户流程清单：

![招聘方流程清单](stage4-previews/stage4-recruiter-onboarding.png)

求职者 AI 简历诊断入口：

![求职者 AI 简历诊断](stage4-previews/stage4-seeker-ai-diagnosis.png)

账号页邮箱验证与隐私/AI 授权面板：

![账号信任面板](stage4-previews/stage4-account-trust.png)

AI 用量页空数据状态（有数据链路已由真实 AI 测试验证，本截图未伪造数据）：

![AI 用量页](stage4-previews/stage4-ai-usage-empty.png)

隐私政策内测草案与运营方待补充提示：

![隐私政策](stage4-previews/stage4-legal-privacy.png)

注册页角色预选与协议/AI 授权勾选：

![注册授权勾选](stage4-previews/stage4-register-consent.png)

手机端工作台导航：

![手机端工作台导航](stage4-previews/stage4-mobile-navigation.png)

## 附录：运行环境说明

开发过程中 Harness 曾报 `DeepSeek Messages SSE event type mismatch / MALFORMED_RESPONSE`。经核对，AI Recruit 项目源码和测试产物中没有该错误字符串，项目的 DeepSeek 客户端固定调用 `POST /chat/completions` 且 `stream: false`，只解析完整 JSON，不使用 Messages SSE 解析器；失败时也没有项目命令在运行。该异常属于 Harness 模型调用层，不是 AI Recruit 代码错误；未修改 AI Recruit 的 DeepSeek 业务接口，本轮业务开发与测试均继续在真实项目上执行完成。
