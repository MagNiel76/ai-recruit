# AI Recruit 第六阶段开发与验收报告

> 阶段：完整内测准备（从本地项目到公网邀请制内测前的全部可自主完成工作）
>
> 编写日期：2026-12-30（Asia/Shanghai）
>
> 结论：**代码与本地验证已完成，仍停在正式公网部署之前，没有上线，也没有招募外部真实内测用户。**

## 0. 最终结果速览

| 项目 | 实际结果 |
|---|---|
| 最终生产构建 ID | `MOPr2BG9R_24ycQiHD5md`（Next.js 16.5.3，本机构建通过） |
| 最终确定性回归 | **58 项通过 / 0 失败**：单元 15、真实 API 31、真实浏览器 E2E 12 |
| 真实 DeepSeek 最新回归 | **4 个用例全部通过 / 0 失败**：5 邀请账号彩排、九类全链路、岗位编辑、求职者诊断 |
| 数据库迁移 | `001`–`009`，未重置、未清空业务数据库 |
| 生产配置检查（真实本机环境） | **未通过：10 个阻塞项、4 个警告**；另用完整生产配置夹具验证检查逻辑可通过（0 阻塞、0 警告） |
| 备份恢复 | 全量 JSON 备份 31 张表；恢复至临时库后 31 张表计数一致，`bytea` 简历恢复为 `deadbeef` 字节；临时库和样例已清理 |
| 密钥泄露扫描 | 扫描 `.next/static`、`.next/server`、`test-results` 共 1,606 个文件，未发现已配置密钥值 |
| 最终数据库 | 业务库与测试库迁移 `001`–`009`，业务数据/测试数据均为 0，种子配置保留 |
| 公网状态 | **未部署**。没有购买/注册域名、SMTP、云数据库或支付服务，也没有发送真实外部邮件 |

> 本机没有 Git，无法提供 commit 或 `git diff`。本报告以真实文件、迁移记录、构建产物与测试日志为依据。

## 1. 约束与未改变的核心规则

- 未修改匹配评分公式、五维权重、状态计分、证据校验逻辑、规则版本 `weighted-evidence-v1` 和核心招聘规则。
- 未重置、清空或删除业务数据库；迁移 001–009 均为新增表、列、约束、触发器修复与种子更新。
- 未降低 AI 输出结构校验来换通过率；未伪造 AI 结果；真实失败日志保留。
- 未购买服务、注册外部账号、付款、发送真实用户邮件或接入在线支付。
- 未把部署准备误报为已上线；生产域名、TLS、SMTP、受管数据库、合法主体等需要用户/负责人提供后才能执行。

## 2. 已完成任务与文件

### 2.1 分布式限流（F4）

- 新增迁移 `db/migrations/008_phase6_readiness.sql` 的 `rate_limit_buckets` 表与过期索引。
- `lib/server/request-security.ts` 改为 PostgreSQL 固定窗口原子自增（`INSERT ... ON CONFLICT DO UPDATE ... RETURNING`），多实例共享计数；共享存储不可用时 fail-closed。
- 34 个 API 路由共 38 处限流调用改为 `await enforceRateLimit`；登录、注册、找回密码、上传、AI、反馈、运营写接口等均走统一限流。
- `scripts/commercial-maintenance.ts` 增加过期限流窗口清理。
- 验证：专项 API 测试用 4 次找回密码请求触发 429、核对 `Retry-After` 与 `rate_limit_buckets.hits`；全量回归通过。

### 2.2 管理员 MFA（F9）

- 新增迁移表 `admin_mfa_credentials`：AES-256-GCM 加密 TOTP secret、恢复码只存 SHA-256、失败次数与锁定时间、动态码防重放 step。
- 新增 `lib/server/mfa.ts`：Base32 secret、RFC 6238 TOTP、恢复码、加密/解密、启用/关闭/校验、失败锁定。
- 新增 API：`/api/auth/mfa/setup`、`/api/auth/mfa/enable`、`/api/auth/mfa/disable`。
- 登录接口支持 `mfaCode`；启用后密码登录返回 401 与 `MFA_REQUIRED`，错误/重放返回 `MFA_INVALID`，锁定返回 `MFA_LOCKED`，恢复码可登录。
- `/account` 新增管理员 MFA 面板；支持手动密钥、一次性恢复码展示与关闭 MFA。
- 生产模式下 `requireAdminUser(..., { requireMfa: true })` 对未启用 MFA 的管理员敏感写操作返回 403 `MFA_SETUP_REQUIRED`；已在生产构建上实际验证登录 200、读取 200、写操作 403。
- 需在服务器设置 `MFA_ENCRYPTION_KEY`（至少 32 字符随机值）；生产配置检查会强制核对。

### 2.3 用户数据导出与注销留存（F8）

- 新增 `lib/server/data-export.ts` 与 `/api/auth/export`：导出账号资料、授权、简历文本/解析、候选人/岗位、AI 分析、匹配、面试、套餐/点数/流水、订单、AI 用量、反馈、相关审计与第一方事件；不导出密码哈希、Cookie、MFA 密钥/恢复码、令牌或管理员内部密钥。
- 原始文件不直接嵌入 JSON，导出提供受控 `fileDownloadPath`；隐私政策与账号页已同步说明。
- `deleteUserAccount` 改为：删除个人资料、简历、岗位、候选人、AI 分析、匹配、面试、反馈与账号级用量；财务订单、点数流水、退款冲正与审计用户引用置空，保留主体哈希与金额/点数/状态。
- 新增 `account_deletions`，仅记录主体哈希、角色与留存计数。
- 修复迁移 `009_phase6_account_delete_guard_fix.sql`：不可变触发器只允许注销事务中把允许的 `user_id`/`actor_user_id` 置空，其他更新/删除仍拒绝。该问题在真实测试中暴露并已重新测试。
- 测试：导出 200 且含订单/流水/反馈、不含敏感字段；注销后用户/反馈删除，订单、流水、审计、注销计数保留且用户引用为 NULL。

### 2.4 订单完整状态机（D4/D5）

- `lib/server/orders.ts` 扩展状态：`pending_payment`、`paid`、`partially_refunded`、`refunded`、`cancelled`、`failed`。
- 新增取消、支付失败、部分退款、冲正；支持 `points`、`amountCents`、`idempotencyKey`；拒绝超额、点数已使用、状态非法、重复确认。
- 新增 `billing_order_refunds` 不可变退款/冲正台账；`billing_orders` 增加累计退款点数/金额与时间字段。
- `/api/ops/orders` 支持 `confirm`、`refund`、`reverse`、`cancel`、`fail`；后台订单面板增加取消、失败、部分退款、冲正和累计退款展示。
- 部分退款/冲正要求未使用点数；异常订单可人工核对后通过有审计的调整处理。
- 测试：完整闭环与新增状态机均通过，审计动作覆盖 `order.cancel`、`order.fail`、`order.refund`、`order.reversal`。

### 2.5 AI 价格版本管理与成本校准（E4）

- 新增迁移表 `ai_price_versions`，内置 `deepseek-cny-2026-12-29` 版本。
- 新增 `lib/server/ai-price-store.ts`、`/api/ops/pricing`（GET/POST/PATCH）与 `/ops` 价格版本面板；支持创建、校验、启用与恢复默认版本。
- `lib/server/ai-telemetry.ts` 按每次调用时启用版本估算成本并写入 `ai_usage_events.price_version`；`lib/server/ai-pricing.ts` 支持模型价格表校验与传入定价快照。
- `scripts/ai-reconcile.mjs` 增加 `activePriceVersion`，并保留空库退出 0、差异退出 1 的行为。
- 测试：价格表结构校验单元测试、管理员创建/启用/恢复 API 测试、真实 AI 遥测扣点与版本记录。

### 2.6 全 API 严格校验、统一错误与账号枚举时序（F3）

- 58 个 API 路由审计：57 个使用 `handleApiError` / 统一错误响应；`/api/health` 为专用安全 503 状态，不返回错误细节。
- 原有宽松 UUID 正则已移除，剩余路由改用 `isValidUuid`；登录对不存在账号执行等成本 bcrypt 比较。
- 新增导出、批量邀请、事件、MFA、定价、订单动作均做类型、范围、状态、枚举、大小限制和 Origin/权限校验。
- 专项 API、跨站/未授权/超大请求、角色隔离与生产未认证 API 冒烟通过。

### 2.7 第一方漏斗事件（G5）

- 新增迁移表 `product_events`、`lib/server/events.ts`、`/api/events`、`lib/analytics.ts`、`components/analytics/first-party-event.tsx`。
- 允许事件：首页访问、注册开始/完成、登录完成、简历上传、AI 请求/完成/失败、反馈、套餐查看、面试开始、订单创建/到账/退款、邀请码创建、限流、管理员动作。
- 只保存事件名、时间、页面路径、角色、匿名 visitorId/主体哈希与少量非敏感属性；不保存简历正文/提示词；写入失败不影响业务。
- 新增 `scripts/funnel-report.mjs` 与 `pnpm funnel:report -- --days 30`；隐私政策与用户协议版本更新为 `2026-12-30` 并说明第一方统计。

### 2.8 移动端触控、键盘与无障碍（B5）

- `app/globals.css` 增加全局 `focus-visible` 轮廓、`touch-action: manipulation`、粗指针 44px 最小触控目标与 checkbox/radio 24px、reduced-motion 保持。
- 站点/工作台移动菜单按钮调整为 44×44；保留移动抽屉焦点圈定/Tab 循环与 Escape 关闭、跳过主要内容链接。
- 27 个浅色区域组件将低对比度辅助文字 `text-slate-400` 提升为 `text-slate-500`（深色区域保留原样）。
- 新增桌面核心流程与手机端无障碍 E2E：390×844 视口、无横向溢出、跳过链接、键盘 Tab、移动导航打开/关闭。
- 说明：尚未做真实读屏软件（VoiceOver/NVDA）人工验收；上线前建议补一次人工可达性测试。

### 2.9 AI 输出稳定性与失败安全

- 新增 `lib/server/json-output.ts`：处理 BOM/零宽字符、Markdown 围栏、前后说明文字并提取首个完整 JSON；**不补全截断、不修复缺失字段、不降低核心业务校验**。
- 6 个 AI 服务统一使用新解析器；新增 JSON 解析与价格表单元测试。
- 自动重试仅对输出结构校验失败/可恢复上游异常最多重试一次；第二次尝试在 DeepSeek 请求前追加严格 JSON 约束系统提醒；失败日志带 requestId、feature、attempt、errorCode。
- 商业化预占/结算语义保持不变：成功保存才扣一次；失败、取消、超时、未保存释放点数；真实成本仍写遥测；`ai_usage_events` 与 `ai_quota_reservations` 对账。
- 真实 AI 最新一轮全部通过；历史 `INVALID_OUTPUT` 失败日志仍保留，不能宣称模型永远不会波动。

### 2.10 生产部署代码与运营准备

- `lib/server/db.ts`：支持 `DATABASE_SSL`、`DATABASE_SSL_REJECT_UNAUTHORIZED`、连接池大小/超时环境变量；`scripts/db-migrate.mjs` 支持 `MIGRATION_DATABASE_URL` 与 TLS。
- `scripts/check-production-config.mjs` 增强：要求云数据库 TLS、MFA 密钥、强制管理员 MFA、禁止关闭邮箱验证/邀请制；提醒 AI 告警 Webhook。
- 新增 `scripts/backup-database.mjs`（`pnpm backup:export`）与 `scripts/restore-database.mjs`（`pnpm db:restore`）；支持 bytea，恢复目标强制包含 `test`/`restore` 且需 `--confirm`。
- 新增 `scripts/health-check.mjs`（`pnpm health:check`，可配置 Webhook 告警）、`scripts/check-secret-exposure.mjs`（`pnpm security:scan`）、`scripts/funnel-report.mjs`、`scripts/beta-config.mjs`。
- 新增 `deploy/nginx/ai-recruit.conf.example`、`deploy/systemd/ai-recruit.service.example`、`deploy/README.md`。
- `/ops` 新增批量邀请码生成与价格版本面板；`scripts/beta-config.mjs` 支持查看/调整 `beta_trial` 月度体验额度并显式确认。
- 文档：`stage6-public-deployment.md`、`stage6-beta-operations.md`、`stage6-beta-user-guide.md`、`stage6-incident-rollback.md`、`stage6-legal-review-checklist.md`。

## 3. 测试实际结果

### 3.1 最终确定性回归

日志：`test-results/stage6-final-ci-2.log`（以最终一次为准）。

| 层级 | 数量 | 结果 |
|---|---:|---|
| 离线单元测试 | 15 | **15 通过 / 0 失败** |
| 真实 API + 独立 PostgreSQL + 本地 SMTP + 测试服务 | 31 | **31 通过 / 0 失败** |
| 真实 Chrome 桌面/手机 E2E | 12 | **12 通过 / 0 失败** |
| **总计** | **58** | **全部通过，退出码 0** |

覆盖：

- 单元：DeepSeek 价格/高峰时段/费用、AI 遥测重试/失败、生产邮箱策略、证据与评分复算、JSON 解析、价格表校验。
- API：套餐/点数/并发/幂等/预算/失败释放/off-shadow 回滚、邮箱验证与找回密码、协议与 AI 授权、公共安全头/Origin/超大请求、上传与归属隔离、注销、岗位编辑事务、运营后台、反馈、邀请码一次性/哈希/批量、人工订单全状态与部分退款/冲正、分页、MFA、导出与注销留存、漏斗、分布式限流、价格版本、5 邀请账号彩排、健康检查。
- E2E：招聘方上传解析/候选人收藏、求职者上传与账号导出入口、注册意图、找回密码、反馈/点数/运营、移动端 390px 无溢出/跳转/触控目标/键盘/抽屉关闭。
- 真实 DeepSeek（独立 live-ai，不计入 58 项确定性）：5 邀请账号彩排、九类全链路、岗位编辑、求职者诊断。

### 3.2 真实 DeepSeek 回归

日志：`test-results/stage6-live-ai.log`，测试服务器日志 `test-results/server-qa-20261229164845-f78d6a.log`。**4 个用例全部通过 / 0 失败**：

- 5 个邀请账号彩排：邀请码注册、上传、真实诊断、40→36 点、反馈、管理员可见；诊断 Token 分别 **6,456 / 6,270 / 6,367 / 6,600 / 6,644**。
- 九类功能全链路：招聘方 Token **21,381**、估算 **¥0.05431752**、剩 **29 点**；求职者 Token **28,034**、估算 **¥0.0636086**、剩 **24 点**。
- 岗位编辑：新 JD 分析版本生成并保留旧版本，扣点正确。
- 求职者单独真实诊断：Token **6,597**。
- 尚未做生产级高频压力或真实用户长周期真实模型稳定性证明；历史失败日志仍在 `test-results/`。

### 3.3 生产构建、冒烟与配置

- `pnpm typecheck` 退出码 0（`test-results/stage6-final-typecheck-3.log`）；`pnpm build` 成功（`test-results/stage6-final-build-2.log`），最终 Build ID 为 `MOPr2BG9R_24ycQiHD5md`。
- 生产模式冒烟（`stage6-production-smoke.log`）：公开页 200；受保护页面未登录 307；`/api/health` 200/`database: ok`/带请求 ID；无邀请码注册 403 `INVITE_REQUIRED`；未认证运营/导出/MFA/批量 API 401；CSP 生产安全、HSTS、隐藏 `X-Powered-By`。
- 生产管理员 MFA 强制实测（`stage6-production-mfa-enforcement.log`）：未启用 MFA 的管理员登录 200、运营读取 200、敏感写操作 403 `MFA_SETUP_REQUIRED`；临时管理员与限流/事件清理为 0。
- 真实本机配置检查：`stage6-config-check-actual.log`，**10 个阻塞项、4 个警告**。阻塞项：缺 `APP_ORIGIN`、数据库指向本地嵌入式、数据库未启用 TLS、缺 `SMTP_HOST`、缺 `MAIL_FROM`、缺 `LEGAL_OPERATOR_NAME`、缺 `LEGAL_CONTACT_EMAIL`、缺 `MFA_ENCRYPTION_KEY`、`ADMIN_MFA_REQUIRED` 未设 true、`TRUST_PROXY_HEADERS` 未设 true。
- 完整生产配置夹具（不含真实密钥）检查通过：`stage6-config-check-fixture.log`，0 阻塞、0 警告。这仅验证检查逻辑，不代表真实生产配置已完成。
- 密钥扫描：最终 `stage6-secret-scan-final.log`，1,606 个文件、0 命中（上一轮 `stage6-secret-scan.log` 扫描 1,593 个文件，同样 0 命中）。
- 健康检查脚本：`stage6-health-check.log`，本机开发服务 200/`database: ok`。

### 3.4 备份与恢复

- 源测试库插入带 `deadbeef` bytea 的临时简历；`pnpm backup:export` 生成 31 张表 JSON，源样例清理。
- 在临时恢复库 `ai_recruit_test_restore_phase6` 执行迁移 001–009 并恢复：31 张表计数一致；恢复简历 `encode(file_bytes,'hex') = deadbeef`；临时恢复库已删除。
- 日志：`stage6-backup-export.log`、`stage6-backup-restore.log`。
- 这验证了应用层 JSON 逻辑备份/恢复；正式生产仍应优先使用受管数据库快照/PITR，并定期在独立恢复库演练。

### 3.5 数据库最终状态

最终只读复核（日志 `stage6-final-db-links-dev.log`）确认：

- 业务库与测试库均应用迁移 `001`–`009`。
- 业务表、测试数据表、限流窗口、MFA 凭据、退款冲正台账、注销记录、产品事件全部为 **0**。
- 种子配置：`plans=1`、`plan_features=10`、`ai_feature_prices=10`、`ai_price_versions=1`。
- 无 `qa+%`/`stage5.%`/`stage6.%` 遗留账号，无 `ai_recruit_test_restore_%` 临时恢复库。
- 文档链接检查：8 个文件、69 个本地链接、0 断链；开发服务 `http://127.0.0.1:3000/login` 返回 200。

## 4. P1/P2 状态

| 项目 | 状态 | 说明 |
|---|---|---|
| F4 分布式限流 | 完成 | PostgreSQL 共享窗口原子计数 |
| F9 管理员 MFA | 完成 | TOTP/恢复码/登录/生产写操作强制 |
| F8 数据导出与注销留存 | 完成 | API/UI/隐私文本/去标识化财务审计 |
| D4 订单取消与人工到账 | 完成 | 待支付取消/失败/到账 |
| D5 部分退款/冲正/异常/对账 | 完成 | 幂等、有审计；仅允许未使用点数 |
| E4 价格版本与成本校准 | 完成 | 版本管理/启用/遥测/对账 |
| F3 严格校验与账号枚举时序 | 完成代码可验证范围 | API 统一错误、UUID/枚举、登录等成本 bcrypt |
| G5 第一方漏斗 | 完成 | 事件/汇总脚本/隐私更新 |
| B5 触控/键盘/对比度无障碍 | 完成代码与自动化 | 未做真实读屏软件人工验收 |
| D8 在线支付 | 未实现（P2） | 需商户/渠道/结算/退款/合规资料，不伪造 |

## 5. 未完成/未验证的外部项

1. 正式域名、DNS、TLS 证书与公网反向代理未配置；只在生产构建上完成本机 HTTP 冒烟。
2. 真实受管 PostgreSQL 未接入；当前业务库仍是本机 embedded PostgreSQL；生产 TLS 连接与云备份未实测。
3. 真实 SMTP 未配置；真实外部邮件未发送；邮箱验证/找回密码仅用测试 SMTP 捕获验证。
4. 法务主体、隐私/协议/AI 告知未由律师审核；财务审计留存期限尚未由法务确认。
5. 管理员 MFA 密钥、管理员名单、DeepSeek 生产预算/告警 Webhook 未配置到真实服务器。
6. 真实外部用户尚未招募/发送邀请；没有真实用户长周期使用数据。
7. 专业读屏/人工对比度/WCAG 全站审计、公网渗透测试、压力测试未执行。
8. 在线支付/自动续费/发票未实现。
9. 实际生产配置检查未通过（10 个阻塞项）；不得将夹具通过视为真实上线条件满足。

## 6. 需要用户亲自操作的事项

1. 购买/解析正式域名并配置 TLS；提供 `APP_ORIGIN`。
2. 创建受管 PostgreSQL、TLS 连接串、备份/PITR 与独立恢复库；设置 `DATABASE_URL`/`MIGRATION_DATABASE_URL`/`DATABASE_SSL`。
3. 配置真实 SMTP 与 SPF/DKIM/DMARC；执行 `pnpm smtp:verify -- --to <真实测试邮箱> --confirm`，并完成真实注册验证/找回密码。
4. 确认法律主体与联系邮箱，完成隐私政策、用户协议、AI 数据处理授权及留存期限的法务审核。
5. 生成并妥善保存 `MFA_ENCRYPTION_KEY`；创建首个真实管理员并执行 `pnpm admin:grant -- <邮箱> owner`，登录后启用 MFA 并离线保存恢复码。
6. 配置 DeepSeek 生产 Key、日预算、AI 告警 Webhook 与监控。
7. 在服务器执行 `pnpm config:check`、生产构建、数据库迁移、`pnpm security:scan -- --include-logs`、备份恢复演练与公网 HTTPS 冒烟。
8. 决定是否继续接入支付/发票；未接入前不要对外承诺收费能力。
9. 完成人工无障碍/法务/安全复核后，再批量生成邀请码并通知首批真实内测用户。

## 7. 从当前状态到真实公网内测的最后步骤

1. 准备云数据库与服务器环境（Node 24 + pnpm + 反向代理 + TLS）。
2. 复制 `.env.production.example` 到服务器环境文件，填入真实值。
3. 部署代码，执行 `pnpm db:migrate`，确认迁移到 009。
4. 执行 `pnpm config:check`（必须 0 阻塞）、`pnpm typecheck && pnpm build`、`pnpm security:scan -- --include-logs`、`pnpm health:check`。
5. 按 `deploy/` 模板配置 Nginx/systemd，启动服务；确认只监听回环地址。
6. 使用真实管理员账号启用 MFA；验证普通账号无法访问 `/ops`。
7. 配置 `AI_ALERT_WEBHOOK_URL` 与外部 `HEALTHCHECK_URL`，验证告警投递。
8. 执行备份并用独立恢复库演练；记录恢复点。
9. 按 `stage6-public-deployment.md` 第 8 节做真实 HTTPS 双角色、手机端、邮件、邀请码、反馈、点数、管理后台、退款冲正与安全冒烟。
10. 法务签字确认后，才向真实外部用户发送邀请；在此之前明确对外称“尚未上线”。

## 8. 补充证据与文件索引

- 公网部署手册：[stage6-public-deployment.md](stage6-public-deployment.md)
- 内测运营/管理员手册：[stage6-beta-operations.md](stage6-beta-operations.md)
- 用户操作说明：[stage6-beta-user-guide.md](stage6-beta-user-guide.md)
- 故障与回滚：[stage6-incident-rollback.md](stage6-incident-rollback.md)
- 法务审核准备：[stage6-legal-review-checklist.md](stage6-legal-review-checklist.md)
- 部署模板：[deploy/README.md](../deploy/README.md)
- 第五阶段基线：[stage5-development-report.md](stage5-development-report.md)
- 测试日志目录：`test-results/`（已 gitignore；失败与成功日志均保留）

> 本报告不把“已准备好部署代码”写成“已上线/已通过公网验收”。最终上线以用户完成第 6/7 节人工步骤和真实生产验证为准。
