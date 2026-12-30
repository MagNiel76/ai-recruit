# AI Recruit 生产部署与内测运行手册（第五阶段）

> 本手册描述如何把当前代码部署到受控的邀请制内测环境。它不替代云服务商、邮件服务商、数据库服务商和法务的专业意见；本机 embedded PostgreSQL 和 `.env.local` 不能直接用于公网生产。

## 1. 上线前必须由负责人确认

- 正式域名与 HTTPS 证书（或使用 Caddy 自动 HTTPS）。
- 受管 PostgreSQL（含自动备份、加密、访问控制和监控），不要使用 `pnpm db:start` 的本地嵌入式数据库作为生产库。
- 真实 SMTP 发件服务与已认证发件域名。
- 运营主体名称、联系邮箱、地址和最终法律文本，经法务审核。
- 套餐价格、免费额度、点数单价、有效期、退款规则和是否开放真实收费。
- DeepSeek 余额/预算与告警接收方式。
- 如果启用在线支付：商户主体、支付渠道、结算账户、退款和发票流程（当前代码未接入在线支付）。

## 2. 生产环境变量

参考 `.env.production.example`，由部署平台的 Secret/环境变量管理注入，不要提交真实密钥。

最低要求：

| 变量 | 要求 |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | 受管 PostgreSQL 连接串，建议 `sslmode=require`；不要指向 127.0.0.1:55432 的本地嵌入式库 |
| `APP_ORIGIN` | 正式 HTTPS Origin，例如 `https://app.example.com`，不要带路径和末尾斜杠 |
| `DEEPSEEK_API_KEY` | 仅服务端使用，不进入客户端变量 |
| `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_REQUIRE_TLS`、`SMTP_USER`、`SMTP_PASSWORD`、`MAIL_FROM` | 真实发信配置 |
| `EMAIL_VERIFICATION_ENFORCED` | 建议 `true`；不设置时生产默认 true |
| `LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL` | 正式法律文本实体信息 |
| `TRUST_PROXY_HEADERS` | 在可信反向代理后显式设为 `true`；没有可信代理时保持 `false` |
| `BETA_INVITE_REQUIRED` | 邀请制内测保持 `true`（生产默认 true） |
| `BILLING_MODE` | 灰度观察用 `shadow`，正式扣点用 `enforce`；应急可改 `off` |
| `AI_GLOBAL_DAILY_BUDGET_CNY` | 平台每日估算 AI 成本上限，建议先保守设置 |
| `AI_USER_DAILY_BUDGET_CNY` | 单账号每日估算成本上限 |

检查配置（只输出缺失变量名，不输出密钥值）：

```bash
pnpm config:check
```

执行前需确保当前进程能读取生产环境变量；脚本在没有 `DATABASE_URL` 时会尝试加载 `.env.local`，不要把生产密钥放进该文件。

## 3. 数据库准备与迁移

1. 创建独立的受管 PostgreSQL 数据库与最小权限业务账号；备份由数据库服务商或运维负责。
2. 设置 `DATABASE_URL` 并执行迁移：

```bash
pnpm db:migrate
```

迁移按 `001`–`006` 顺序执行，只新增表/约束；已有迁移不会被重复执行。不要运行 `DROP`、`TRUNCATE` 或清库脚本。

3. 首次部署后保留迁移日志和数据库时点备份。上线前应在一个独立测试库先执行迁移并运行测试。
4. 需要回滚应用时，优先切回上一版本应用产物并保留数据库；如果必须回滚数据库迁移，应从备份恢复，不要手工删除正在使用的表。

## 4. 构建与启动

推荐 Linux 服务器 + Node.js LTS + pnpm。构建和生产启动需要数据库可访问及必要环境变量：

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
pnpm start --hostname 127.0.0.1 --port 3000
```

生产启动后检查：

```bash
curl -fsS http://127.0.0.1:3000/api/health
```

健康检查只应返回服务名、`database: "ok"`、耗时和时间，不应包含数据库连接串或 API Key。

## 5. 反向代理与 HTTPS

反向代理是必需的安全边界，必须：

- 终止 HTTPS，只对外暴露 443（80 重定向到 443）。
- 覆盖而不是追加客户端的 `X-Forwarded-For`、`X-Forwarded-Host`、`X-Forwarded-Proto`、`Host`。
- 限制请求体大小作为第二层保护（应用层也有 512KB JSON / 11MB 上传限制）。
- 设置 `APP_ORIGIN` 为与对外访问完全一致的 HTTPS Origin。
- 在代理确认已覆盖转发头后设置 `TRUST_PROXY_HEADERS=true`。

### Caddy 示例

```caddy
app.example.com {
  encode zstd gzip
  request_body {
    max_size 12MB
  }
  reverse_proxy 127.0.0.1:3000 {
    header_up X-Forwarded-For {remote_host}
    header_up X-Forwarded-Proto {scheme}
    header_up X-Forwarded-Host {host}
    header_up Host {host}
  }
}
```

Caddy 会自动申请/续期 HTTPS 证书；请按实际域名调整。反向代理配置完成前不要设置 `TRUST_PROXY_HEADERS=true`。

### Nginx 示例

```nginx
server {
  listen 443 ssl http2;
  server_name app.example.com;

  ssl_certificate     /etc/letsencrypt/live/app.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;
  client_max_body_size 12m;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
  }
}
server {
  listen 80;
  server_name app.example.com;
  return 301 https://$host$request_uri;
}
```

不要把客户端自带的 `X-Forwarded-For` 原样转发给应用；上面的 `$remote_addr` 会覆盖它。

## 6. SMTP 与邮件验证

配置 SMTP 后，先运行真实发信测试：

```bash
pnpm smtp:verify --to your-recipient@example.com --confirm
```

注意：

- 该命令会真的发送一封验证邮件，必须由运维人员明确执行。
- 确认收到邮件、SPF/DKIM/DMARC 通过、链接域名与 `APP_ORIGIN` 一致。
- 再在浏览器中走一次“注册 → 验证邮件 → 确认邮箱 → 忘记密码 → 重置密码 → 新密码登录”。
- SMTP 未配置时注册仍可成功，但不会伪造“已发送”；生产环境使用 AI 前需要验证邮箱，相关页面会明确提示邮件不可用。

## 7. 管理员初始化

管理员权限不通过公开注册开放。先用普通方式注册一个受控账号，再由服务器本机执行：

```bash
pnpm admin:grant -- ops@example.com owner
```

可授予 `owner`、`admin` 或 `support`；`support` 为只读角色。撤销/停用：

```bash
pnpm admin:grant -- ops@example.com --revoke
```

初始化和角色变更会写入 `audit_logs`。管理员账号应使用强密码、限制人员范围；如需更高保障，应另行启用 MFA/单点登录（当前代码未实现 MFA）。

运营后台地址：`/ops`。普通用户不能访问；如果忘记撤销旧管理员，应立即执行上述停用命令。

## 8. 套餐与点数运营

当前默认套餐 `beta_trial`（内测体验版）：

- 默认每月 40 点（配置在 `plans`、`ai_feature_prices` 中，可在数据库中由运营发布；当前未提供可视化套餐编辑页面）。
- 10 类 AI 功能点数、最大输出 Token、单次最大估算成本在 `ai_feature_prices` 中。
- 免费/赠送/付费/人工调整都进入 `ai_credit_lots` 与 `ai_credit_transactions`，不直接改余额。
- 管理员可以在 `/ops` 对用户进行点数发放/扣减，必须填写原因；流水和审计不可更新。
- 月度赠送在用户首次使用商业化 AI 或查看套餐页时幂等发放；过期预占可用以下命令回收：

```bash
pnpm commercial:maintain
```

建议将该命令配置为定时任务（例如每 10 分钟），并监控退出码。

当前未接入在线支付；不要向用户承诺在线支付、发票或自动续费。`/ops` 已可人工创建订单、确认到账并对未使用点数全额退款；待支付订单取消、部分退款/冲正与财务留存仍需在商户/财务/法务确认后完善。

## 9. AI 成本与告警

- 调用前按功能配置的最大估算成本预占用户与全局每日预算；超过上限返回 `AI_BUDGET_EXCEEDED`，不调用上游。
- 用户失败/取消/保存失败不扣点数，但上游实际估算成本仍计入预算。
- `ai_usage_events` 记录每次上游尝试；`ai_usage_report.mjs` 可按时间窗口输出失败率、Token、费用与功能统计：

```bash
pnpm ai:usage -- --json
```

- 通过 `AI_ALERT_*` 配置运营告警阈值，建议接入定时任务/监控平台。成本是估算值，实际扣费以 DeepSeek 账单为准。
- 对账脚本核对已结算/已释放/已过期预占的实际估算成本与对应遥测汇总；空数据退出 0，发现差异退出 1：

```bash
pnpm ai:reconcile
```
- 可选配置 `AI_ALERT_WEBHOOK_URL`：当脚本产生告警时向运维 Webhook 发送最小摘要（不含用户数据、提示词或密钥）；Webhook 发送失败会记录错误但不会掩盖脚本的非零告警退出码。
- 正式对外前应核对 DeepSeek 最新价格，必要时设置 `DEEPSEEK_PRICING_JSON` / `DEEPSEEK_PRICING_VERSION`。

## 10. 备份与恢复

1. 由数据库服务商开启自动备份、时间点恢复和静态加密；定期导出关键表或全库备份。
2. 在独立测试库执行逻辑恢复演练（会创建临时样例用户/点数/反馈/审计、备份到 JSON、创建临时恢复库、迁移并还原，结束后自动清理）：

```bash
pnpm backup:drill
```

该脚本只允许数据库名包含 `test` 的 `TEST_DATABASE_URL`，并拒绝与业务库相同；它不包含 `bytea` 简历原文件的二进制恢复，不能替代生产 `pg_dump`/受管数据库快照备份。真实生产应使用数据库服务商的备份/恢复工具，并在恢复后核对本手册列出的关键表。
3. 至少在上线前做一次**恢复到独立测试库**的演练，确认能恢复 `users`、`resumes`、`jobs`、`ai_usage_events`、`billing_orders`、`ai_credit_lots`、`ai_credit_transactions`、`audit_logs`。
4. 恢复流程：在隔离环境启动新数据库 → 恢复备份 → 用测试库连接串运行只读校验/健康检查 → 经负责人确认后再切换生产流量。不要在正在使用的生产库上直接覆盖恢复。
5. 流水和审计日志默认禁止应用层更新/删除；只有受控清理脚本在显式事务中设置 `app.allow_financial_delete=on` 才能删除。生产数据不要执行该开关，除非是经审批的合规删除流程。
6. 账号注销会删除个人业务数据；最小化财务记录/审计记录的保留策略与期限需在隐私政策和法务确认后落实，当前不提供用户数据导出工作台（P1 待办）。

## 11. 监控与日常检查

- `/api/health`：数据库连通性；用外部监控定时探测，避免暴露到无需授权的公开调试页面。
- `pnpm ai:usage -- --json`：失败率、费用、Token 与功能分布。
- `pnpm ai:reconcile`：定期核对预占成本与遥测成本；`ai_usage_events`、`ai_quota_reservations`、`ai_credit_transactions` 用于排查点数预占、结算和成本，关注 `reserved` 长时间未结算、余额不足和预算触发。
- `audit_logs`：管理员点数调整、反馈处理、邀请码操作。
- 邮箱验证、找回密码、SMTP 发送失败率；真实用户反馈 `/feedback` 与 `/ops`。

## 12. 回滚与应急开关

- `BILLING_MODE=off`：快速关闭商业化扣费/功能权限门禁，让 AI 调用回到旧行为（成本预算仍生效）。
- `BILLING_MODE=shadow`：只观察不扣不阻断，适合灰度切换。
- `BETA_INVITE_REQUIRED=false`：关闭邀请码要求（仅经负责人批准；公开生产不建议）。
- `FEEDBACK_ENABLED` 默认启用；当前页面/接口未关闭时可不设置。
- 管理员停用：`pnpm admin:grant -- <email> --revoke`。
- 回滚前先保存当前数据库备份与应用日志；保留 `.env` 配置，不要删除密钥。

## 13. 内测前检查清单

- [ ] `pnpm typecheck`、`pnpm test:ci` 通过。
- [ ] 在最终生产构建上完成健康检查、安全头、注册/邀请码、邮箱验证、找回密码、AI 扣点、反馈、管理员权限冒烟。
- [ ] `pnpm config:check` 无阻塞项；`APP_ORIGIN`、HTTPS、反向代理、`TRUST_PROXY_HEADERS` 已核对。
- [ ] SMTP 真实收件、SPF/DKIM/DMARC、邮件链接与 `APP_ORIGIN` 一致。
- [ ] 法律文本运营主体、隐私政策与 AI 授权已审核。
- [ ] 受管 PostgreSQL 自动备份、独立恢复演练通过。
- [ ] 管理员名单最小化，强密码，敏感操作审计可查。
- [ ] DeepSeek 余额与 `AI_GLOBAL_DAILY_BUDGET_CNY`、`AI_USER_DAILY_BUDGET_CNY`、告警接收方式已设置。
- [ ] 内测邀请码/白名单已发放，用户知情同意与反馈入口已说明。
- [ ] 未完成项（分页、岗位编辑、在线支付、MFA、分布式限流、数据导出等）已如实告知内测用户。
