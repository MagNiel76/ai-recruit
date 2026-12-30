# AI Recruit 生产部署模板

本目录只提供可审查的模板，不代表已经完成真实域名、TLS、DNS 或云数据库接入。

## 上线前顺序

1. 准备受管 PostgreSQL、独立恢复库、数据库用户与 TLS；将连接串写入服务器 `/etc/ai-recruit/ai-recruit.env`（权限 600）。
2. 复制 `.env.production.example` 所需变量到服务器环境文件，填入真实 `APP_ORIGIN`、SMTP、法律主体、管理员 MFA 密钥、DeepSeek 预算与告警 Webhook。
3. 在服务器执行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`、`pnpm typecheck`、`pnpm build`。
4. 按模板配置 Nginx 与 systemd；正式域名与证书路径需替换，使用 `nginx -t`、`systemctl daemon-reload`、`systemctl enable --now ai-recruit`。
5. 执行 `pnpm config:check -- --env-file /etc/ai-recruit/ai-recruit.env`，必须无阻塞项。
6. 只通过 HTTPS 访问；在浏览器完成注册邀请码、邮箱验证、登录、求职者上传/AI 诊断、招聘方上传/岗位匹配、管理员 MFA 与订单/退款冒烟。
7. 配置供应商自动备份/时间点恢复，并用 `pnpm backup:export` 与 `pnpm db:restore` 在独立恢复库做演练。
8. 将 `node scripts/health-check.mjs`、`pnpm ai:usage -- --json`、`pnpm funnel:report -- --days 7` 接入外部监控/告警与日志采集。

不要把服务直接暴露为公网无 TLS 端口；不要让 Nginx 覆盖或伪造未受信的 `X-Forwarded-*`，也不要把 `.env` 或备份文件放进前端静态目录。
