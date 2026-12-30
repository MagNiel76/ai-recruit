# AI Recruit 第六阶段：公网邀请制内测部署手册

> 当前状态：**代码与本地验证已完成，尚未公网部署。** 本文是上线执行清单，不表示域名、HTTPS、SMTP、受管 PostgreSQL 或法务主体已经配置完成。

## 1. 上线前必须由负责人提供

| 项目 | 必需内容 | 当前状态 |
|---|---|---|
| 正式域名 | 例如 `beta.example.com`，可解析 A/AAAA 记录 | 未提供 |
| TLS 证书 | 可自动续期的证书（如 Let's Encrypt），或云负载均衡证书 | 未提供 |
| 受管 PostgreSQL | 独立实例、数据库、最小权限用户、TLS、自动备份/PITR、独立恢复库 | 未提供 |
| SMTP | 服务商、主机、端口、TLS、账号、应用密码、发件地址、SPF/DKIM/DMARC | 未提供 |
| 法律主体 | 运营主体全称、隐私联系邮箱、法务审核后的条款/隐私/AI 告知 | 未提供 |
| 管理员 | 真实管理员邮箱与角色；首轮建议 owner + 1 名备份管理员 | 未提供 |
| 管理员 MFA 密钥 | 至少 32 字符随机密钥，仅放服务端环境变量，不走前端/日志/备份代码仓库 | 未提供 |
| DeepSeek | 服务端 API Key、余额、日预算、失败率/成本告警 Webhook | 本机有 Key，生产生产账号与预算未确认 |
| 监控 | 外部 HTTP 健康探测、日志采集、告警接收人 | 未接入云端 |

## 2. 运行环境

- Next.js 16.5.3（App Router、Node.js runtime）
- Node.js 24.x（遵循实际服务器版本）
- 受管 PostgreSQL 15+（本项目本地开发用 embedded PostgreSQL，不作为公网生产方案）
- 进程管理器：systemd、容器平台或云 PaaS；反向代理：Nginx/SLB/云网关
- 构建命令：`pnpm install --frozen-lockfile && pnpm typecheck && pnpm build`
- 启动命令：`node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000`

项目目录模板：

- `deploy/systemd/ai-recruit.service.example`
- `deploy/nginx/ai-recruit.conf.example`
- `deploy/README.md`

## 3. 环境变量

从 `.env.production.example` 创建真实环境文件（权限 600，禁止提交）：

### 必需

- `NODE_ENV=production`
- `APP_ORIGIN=https://你的正式域名`（必须 HTTPS，不能是 localhost）
- `DATABASE_URL=postgresql://...?...`；建议同时设置 `DATABASE_SSL=true`、`DATABASE_SSL_REJECT_UNAUTHORIZED=true`
- `MIGRATION_DATABASE_URL`（可选，推荐使用数据库直连串；未设置回退 `DATABASE_URL`）
- `DEEPSEEK_API_KEY`
- `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_REQUIRE_TLS`、`SMTP_USER`、`SMTP_PASSWORD`、`MAIL_FROM`
- `LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL`
- `TRUST_PROXY_HEADERS=true`（只有可信反向代理覆盖转发头时才可设置）
- `BETA_INVITE_REQUIRED=true`
- `MFA_ENCRYPTION_KEY`（至少 32 字符随机值）
- `ADMIN_MFA_REQUIRED=true`
- `EMAIL_VERIFICATION_ENFORCED=true`

### 建议明确设置

- `BILLING_MODE=enforce`
- `AI_GLOBAL_DAILY_BUDGET_CNY`、`AI_USER_DAILY_BUDGET_CNY`
- `AI_ALERT_WEBHOOK_URL`、`AI_ALERT_WINDOW_HOURS`、`AI_ALERT_MIN_ATTEMPTS`、`AI_ALERT_FAILURE_RATE`、`AI_ALERT_COST_CNY`
- `DB_POOL_MAX`（默认 10）、`DB_CONNECTION_TIMEOUT_MS`、`DB_IDLE_TIMEOUT_MS`
- `FEEDBACK_ENABLED=true`
- `DEEPSEEK_PRICING_VERSION` 或通过运营后台价格版本管理控制

不得把上述任何值写入前端、日志、构建产物或公开仓库。`NEXT_PUBLIC_*` 中不得放密钥。

## 4. 数据库迁移与备份

1. 由平台创建空数据库和最小权限账号；账号只允许业务库 DDL/DML，不授予超级用户。
2. 应用迁移（不重置、不清空现有数据）：

```bash
pnpm db:migrate
```

3. 核对迁移 `001`–`009`：

```sql
SELECT filename, applied_at FROM schema_migrations ORDER BY filename;
```

4. 开启服务商自动备份、时间点恢复、静态加密和跨可用区备份。
5. 逻辑备份与恢复脚本：

```bash
pnpm backup:export -- --output backups/ai-recruit-$(date +%Y%m%d%H%M).json
pnpm db:restore -- --file backups/ai-recruit-YYYYMMDDHHMM.json --confirm
```

`db:restore` 只允许目标库名包含 `test` 或 `restore`，并要求 `RESTORE_DATABASE_URL`，拒绝覆盖业务库。JSON 逻辑备份包含业务字段与 PostgreSQL `bytea` 十六进制文本；大型生产库优先使用数据库服务商快照/PITR。每次发布前至少在独立恢复库演练一次，核对表行数与二进制简历。

## 5. SMTP、域名、HTTPS 与反向代理

1. 配置真实 SMTP 凭据和 SPF/DKIM/DMARC；先在受控测试邮箱执行：

```bash
pnpm smtp:verify -- --to <测试邮箱> --confirm
```

2. 将正式域名解析到反向代理/负载均衡。
3. 配置 TLS 强制跳转和 HTTP→HTTPS 重定向；只允许 TLS 1.2+。
4. 代理必须覆盖以下头：`Host`、`X-Forwarded-Host`、`X-Forwarded-Proto`、`X-Forwarded-For`、`X-Real-IP`；请求体上限至少 12MB（10MB 简历 + multipart 开销）。
5. 应用只监听 `127.0.0.1:3000`，不要直接暴露到公网。
6. 使用 `deploy/nginx/ai-recruit.conf.example` 作为模板，替换域名、证书路径和上游地址。

## 6. 生产安全检查

```bash
pnpm config:check -- --env-file /etc/ai-recruit/ai-recruit.env
pnpm typecheck
pnpm build
pnpm security:scan -- --include-logs
pnpm health:check
```

通过标准：

- `config:check` 无阻塞项；本机 `.env.local` 的检查结果不能替代服务器检查。
- `security:scan` 无发现：前端静态产物、服务端构建目录与指定日志中不包含已配置密钥值。
- `/api/health` 返回 `database: ok`，不返回连接串、密码或 Key。
- 生产响应带 CSP（生产无 `unsafe-eval`/`ws:`）、HSTS、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、COOP，并隐藏 `X-Powered-By`。
- 无邀请码注册必须返回 `INVITE_REQUIRED`；管理员未启用 MFA 时生产敏感写操作必须被 `MFA_SETUP_REQUIRED` 拦截。
- 未登录访问 `/job-seekers`、`/recruiters`、`/account`、`/ops`、`/feedback` 必须 307。
- 登录、找回密码、注册、AI、运营写接口使用 PostgreSQL 共享限流窗口，不能因多实例而失效。

## 7. 上线部署顺序

1. 部署数据库，执行 `pnpm db:migrate`。
2. 配置环境变量并运行 `pnpm config:check`、`pnpm security:scan`（构建后）。
3. 执行 `pnpm build`，用 systemd/容器启动 `next start`。
4. 配置 Nginx/TLS，确认只监听回环地址。
5. 管理员注册 → 执行 `pnpm admin:grant -- <邮箱> owner` → 登录后启用 MFA 并保存恢复码。
6. 配置 `AI_ALERT_WEBHOOK_URL` 与 `HEALTHCHECK_URL`，接入外部监控。
7. 生成内测邀请码（后台批量生成或 API），通过可信渠道发给用户。
8. 在真实 HTTPS 环境完成第 8 节浏览器冒烟。
9. 使用 `pnpm backup:export` 或服务商快照备份，并在独立恢复库验证恢复。
10. 记录上线版本、时间、管理员、备份位置与告警接收人。

## 8. 公网验收冒烟

必须使用真实域名、真实 HTTPS，不能只看本机 HTTP：

- 公开页：`/`、`/login`、`/register`、`/legal/privacy`、`/legal/terms`、`/legal/ai-processing`。
- 注册：无邀请码被拒；使用邀请码注册成功；收到验证邮件；点击验证链接成功。
- 找回密码：收到邮件、一次性重置、旧密码和旧会话失效。
- 求职者：上传 DOCX/PDF、查看解析、提交真实 AI 诊断、看到点数扣减、提交反馈、注销账号（保留去标识化财务记录）。
- 招聘方：上传 PDF、候选人可见/收藏/阶段更新、岗位创建与 JD 分析、真实匹配、AI 点数与预算。
- 管理员：普通用户不能访问 `/ops`；管理员使用 MFA 登录/恢复码；用户搜索、奖励点数、反馈处理、邀请码、订单退款/冲正、审计记录。
- 安全：跨站 Origin、超大请求、异常 DOCX、未授权 API、错误邀请码、重复退款、超额退款、并发生成/点击均按预期拒绝。
- 手机端：390px 宽度无横向溢出、导航可用、44px 触控目标、键盘可达。

## 9. 监控与告警

- `pnpm health:check`：外部存活探测（可设置 `HEALTHCHECK_URL` 与 `HEALTHCHECK_TIMEOUT_MS`）。
- `pnpm ai:usage -- --json`：调用量、失败率、Token、费用、功能分布；可配置 Webhook。
- `pnpm ai:reconcile`：预占成本与遥测成本对账；差异退出 1。
- `pnpm funnel:report -- --days 7`：第一方漏斗事件汇总。
- 结构化日志按 `requestId` 关联；日志不得记录密码、Cookie、API Key、连接串、简历正文或提示词。
- 至少对以下指标告警：健康检查失败、AI 失败率超阈值、AI 日成本接近预算、数据库连接/迁移失败、SMTP 发送失败、管理员 MFA 锁定、备份失败。

## 10. 紧急回滚

详见 `stage6-incident-rollback.md`。关键开关：

- `BILLING_MODE=off`：停止商业化拦截与扣点，AI 调用回到旧行为（成本预算仍生效）。
- `BILLING_MODE=shadow`：只观察不阻断、不扣点。
- 暂停邀请：停止发新邀请码并撤销未使用邀请码。
- 回滚应用：保留数据库迁移（迁移只新增/兼容），切回上一构建；不要直接降级删除新表/列。
- 数据库故障：停止写入、恢复备份/PITR 到隔离库验证后再切换；不要覆盖正在使用的生产库。

## 11. 最后需要人工完成的事

1. 购买/解析正式域名并配置 TLS。
2. 创建受管 PostgreSQL 与备份策略，填入连接串。
3. 配置真实 SMTP、发件域名 DNS 与法务主体信息。
4. 设置 MFA 加密密钥、管理员名单与预算告警。
5. 在服务器执行配置检查、构建、迁移、备份演练与公网冒烟。
6. 由法务审核隐私政策、用户协议与 AI 数据处理告知，确认保留期限。
7. 招募/通知首批真实外部内测用户；在这些步骤完成前，**不要对外宣布已上线**。
