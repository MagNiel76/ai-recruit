# AI Recruit 第五阶段开发与验收报告

| 项目 | 内容 |
|---|---|
| 阶段 | 第五阶段：商业化准备与真实用户内测 |
| 完成日期 | 2026-12-30 |
| 最终生产构建 ID | `M0KPElDNloRz9CxS3rFkp`（Next.js 16.5.3，本机构建通过） |
| 最终确定性回归 | 单元 12/12、真实 API 24/24、真实浏览器 E2E 5/5，共 **41 项全部通过** |
| 真实 DeepSeek 最近回归 | **4 个用例全部通过**：5 个邀请账号真实诊断彩排、九类功能全链路、岗位编辑、求职者诊断；见 3.2 |
| 计划任务状态 | 48 项任务：完成 38、部分完成 5、未开始 5；其中 P0 37 项：**完成 37、部分完成 0、未开始 0** |
| 数据库最终状态 | 业务库与测试库均保留迁移 001–007；用户/业务/审计/流水等业务数据为 0；种子配置：1 个体验套餐、10 条套餐功能、10 条功能价格 |
| 总体结论 | **P0 37/37 完成，商业化核心闭环与受控内测彩排已通过；真实外部人员内测所需的 SMTP、域名/HTTPS、受管数据库、法律主体等生产配置尚未就绪，不具备公开生产条件。** |

> 本报告严格记录实际完成与未完成项，不把计划项或数据模型标为已完成。本机没有 Git，改动清单依据文件系统修改时间、新增路径、测试日志与迁移记录整理。评分公式、权重、状态计分、规则版本 `weighted-evidence-v1` 和核心招聘规则均未修改；未重置或清空业务数据库。

## 1. 成果摘要

第五阶段完成了从“能用的 AI 产品”向“可计量、可控制成本、可运营、可邀请内测”的跨越，核心成果：

1. **套餐与 AI 点数闭环**：新增套餐目录、功能权限、用户套餐、点数批次、不可变流水、额度预占与结算；默认内测体验套餐每月 40 点（可配置，不代表正式售价）；10 类 AI 功能全部接入权限/点数/预算门禁。
2. **扣费语义安全**：一次用户操作最多扣一次；AI 输出校验与上游异常仍保留既有“最多一次安全重试”；失败、取消、超时或结果未保存时返还用户点数，但上游实际估算成本仍计入预算。
3. **成本硬保护**：单次最大估算成本、用户每日与平台全局每日成本预算行锁预占、超限拒绝调用、过期预占释放命令。
4. **运营后台与审计**：独立 `admin_memberships`（不改变求职者/招聘方角色）；`/ops` 提供用户搜索、人工点数授予/扣减、反馈处理、邀请码生成/撤销、AI 成本/毛利概览和审计列表；`admin:grant` 脚本可授予/停用管理员权限。
5. **邀请制内测**：邀请码仅保存 SHA-256，可绑定邮箱、设置有效期、撤销并一次性消费；生产默认要求邀请码，开发默认不要求。
6. **站内反馈**：`/feedback` 与 `/api/feedback`；默认不自动附带简历、JD、面试回答、邮箱或姓名；联系邮箱必须勾选同意才保存；后台可分类处理。
7. **生产安全基础**：`TRUST_PROXY_HEADERS` 与 `APP_ORIGIN` 治理；`proxy.ts` 检查 JSON/上传 Content-Length；`proxyClientMaxBodySize=12mb` 作为流式请求缓冲上限；DOCX ZIP 目录校验限制条目/解压总量/压缩比，提取文本限制 200,000 字符；`/api/health` 与请求 ID；生产配置检查脚本。
8. **体验收尾（部分）**：新增全局 error/not-found、公开法律页加载态、移动端抽屉焦点圈定与 Tab 循环、进行中面试显式放弃/重新开始、浏览器测试水合标记（解决测试在客户端水合前操作导致的不稳定）。
9. **部署准备**：`.env.production.example`、[生产部署与内测运行手册](stage5-deployment-runbook.md)、SMTP 真实验证脚本、商业化维护脚本。
10. **第二轮增量**：数据库 `max_output_tokens` 在 enforce 模式下通过异步上下文真实限制 DeepSeek 输出；AI 用量脚本可选 Webhook 告警，预算拒绝写运营审计；新增测试库逻辑备份/恢复演练脚本；历史/匹配/面试/候选人深析 API 支持稳定 `limit/offset` 分页与“加载更多”；新增岗位独立编辑页与“保存并重新分析 JD”，旧 JD 版本和旧匹配记录保持不变。
11. **第三轮增量**：主简历/候选人/岗位管理列表改为服务端分页，受保护工作台/账号路由加入 loading 且保持未登录 307；新增人工订单创建、确认到账、未使用点数全额退款 API 与审计测试；统一 JSON 结构化日志并用请求 ID 关联 API 请求/AI 失败/错误；新增 5 个邀请账号内测彩排测试与 off/shadow 回滚测试。
12. **第四轮增量**：`/ops` 新增人工订单运营面板（创建、确认到账、退款）；新增 `pnpm ai:reconcile` 成本对账脚本并验证空数据通过、不一致样例失败退出；8 个 API 路由改用严格 UUID 校验，登录账号不存在时执行等成本 bcrypt 比较；新增 5 个邀请账号“邀请注册→上传→真实 AI 诊断→扣点→反馈→管理员可见”的真实彩排并全部通过。

## 2. 实际任务状态（对照 48 项计划）

### 2.1 P0 已完成的主要项（37 项）

- **A1–A2**：基线回归、商业化规则/开关/扣费规则落地。
- **B4**：进行中面试的显式放弃、已答内容保留、状态隔离。
- **C1–C9**：套餐与功能权限、点数批次/流水/预占、10 类功能码与默认体验套餐、老用户兼容、权限检查、原子预占/结算/释放/过期/幂等/FIFO、10 个 AI API 接入、用户套餐/余额/流水页面、失败/重试/取消扣费规则与错误码（离线单元与数据库 API 测试验证）。
- **D1、D2、D3、D6、D7**：管理员成员与 `/ops`、审计日志、人工授予/扣减、月度体验额度幂等发放与预占过期回收命令（`pnpm commercial:maintain`）、收入/成本/毛利概览。
- **E2**：用户/全局每日成本预算、并发预占与超限拒绝。
- **F1、F2、F6、F7**：可信代理/Origin、请求体与上传/DOCX/文本资源限制、生产配置校验与模板、部署运行手册和 SMTP 验证脚本。
- **G1、G3、G4**：站内反馈、邀请码/邀请制开关、运营指标看板。
- **H1、H3、H4、H5**：商业化引擎单元/数据库断言、浏览器 E2E、真实 DeepSeek 扣点回归、并发/失败/预算测试与最终生产构建/安全头/配置 fail-closed 冒烟。
- **S5-B1**：全局 error/not-found、法律页 loading；受保护工作台/账号使用 layout 内鉴权 + Suspense/segment loading；已验证未登录仍返回 307。
- **S5-B2**：历史列表 API 与“加载更多”+ 招聘方简历/岗位/候选人、求职者简历列表服务端分页与分页导航。候选人筛选作用于当前页并在页面明示。
- **S5-F5**：`/api/health`、代理请求 ID；结构化 JSON 访问日志、API 错误日志、AI 重试/失败日志均带请求 ID/错误码等安全字段，不含密钥或简历原文。
- **S5-H2**：新增人工订单创建/确认到账/退款的后端与 API，并真实测试订单支付入账、重复确认拒绝、退款减点、余额、审计；并发/幂等/失败释放/越权测试继续通过。
- **S5-B3**：岗位编辑页 `/recruiters/jobs/[id]/edit` 与“保存并重新分析 JD”API；新 JD 分析与旧版本/旧匹配隔离，真实 DeepSeek 测试通过。
- **S5-E1**：`ai_feature_prices.max_output_tokens` 已在 enforce 模式下通过 `AsyncLocalStorage` 传入 DeepSeek 请求层并取最小上限；数据库迁移 007 与服务常量对齐。单元/API 断言默认 2800 生效。
- **S5-E3**：AI 用量脚本支持 `AI_ALERT_WEBHOOK_URL` 最小摘要告警（已用本地 HTTP Webhook 验证收到告警，脚本保持非零退出码）；预算拒绝写入带 1 分钟节流的 `audit_logs`（`ai.budget_denied`）并已加入 API 测试。
- **S5-H6**：`pnpm backup:drill` 在测试库完成 25 张表逻辑备份、临时恢复库迁移/还原与计数一致性检查（不适用于含 `bytea` 原文件的完整生产备份，生产仍需数据库服务商备份）；off/shadow 回滚测试通过；5 个独立邀请账号完成邀请码注册、上传、真实 DeepSeek 诊断、点数从 40 扣至 36、提交反馈并被管理员搜索可见；最终回归、构建、生产冒烟与本报告完成。该彩排使用本地独立测试库和测试账号，不等同于外部真实用户正式内测或生产级灾难恢复。

### 2.2 P0 部分完成（0 项）

无。H6 的内部彩排、回滚、备份恢复逻辑演练、最终回归/构建/冒烟与报告均已完成；其环境边界（测试库、测试账号，非外部真实用户，非受管 PostgreSQL/HTTPS 生产演练）已如实披露，不计为生产上线完成。

### 2.3 P0 尚未开始（0 项）

无。未全部完成的项目列在 2.2 部分完成。

### 2.4 P1 / P2 状态

- **P1 完成 1 项**：S5-G2 反馈后台状态流转与内部备注（含浏览器测试）。
- **P1 部分完成 5 项**：S5-B5 已实现移动抽屉焦点圈定与 Tab 循环，触控/对比度/完整键盘仍未完成；S5-D4 已有订单、人工到账状态、后端 API 与 `/ops` 运营面板，但还没有待支付订单取消/关闭；S5-D5 已有未使用点数全额退款、退款 UI 与 AI 成本对账脚本，尚未实现部分退款/冲正、订单异常处理；S5-E4 已实现 AI 成本对账与价格版本统计，尚未实现价格版本切换/校准；S5-F3 已为 8 个路由接入严格 UUID、登录账号不存在时执行等成本 bcrypt 比较，但尚未全量覆盖所有路由枚举/统一错误。
- **P1 未开始 4 项**：S5-F4 分布式限流、S5-F8 用户数据导出与注销时账单/审计最小化保留、S5-F9 管理员二次认证/MFA、S5-G5 第一方漏斗事件。
- **P2 未开始 1 项**：S5-D8 第三方在线支付网关。没有商户主体、支付渠道和合规资料，**没有实现假支付页面**。

**数量核对：** 38 + 5 + 5 = 48；其中 P0 37 + 0 + 0 = 37。未完成项不得视为已完成。

## 3. 真实验证结果

### 3.1 最终统一确定性回归

`pnpm test:ci`（日志 `test-results/stage5-round4-final-ci.log`）：

| 检查 | 测试数 | 结果 |
|---|---:|---|
| 离线单元测试 | 12 | **12 通过 / 0 失败** |
| 真实 API 集成 + 独立测试库 + 本地 SMTP | 24 | **24 通过 / 0 失败** |
| 真实浏览器 E2E（本机 Chrome） | 5 | **5 通过 / 0 失败** |
| **总计** | **41** | **全部通过，退出码 0** |

新增覆盖：

- 套餐/点数：月度体验额度 40、成功扣一次、失败释放、流水与余额守恒。
- 幂等/并发：同一幂等键 5 并发只执行 1 次、余额仅 1 点时 6 并发只有 1 次成功、不出现负余额。
- 预算熔断：将账号每日预算设为 0.25 元后，单次最大成本 0.5 元的调用被 `AI_BUDGET_EXCEEDED` 拒绝，未触发业务操作。
- 过期预占：手动过期后 `releaseExpiredReservations` 释放并返还点数。
- 运营后台：普通用户访问 `/api/ops/users` 返回 403；管理员可查询、授予 5 点、写审计；反馈可提交、页面路径去掉查询参数、未同意时联系邮箱不保存；管理员可更新反馈状态与内部备注。
- 邀请码：只保存 SHA-256 与 4 位前缀，明文不落库；绑定邮箱后直接调用 `registerAccount` 在邀请制开关下一次性消费；重复使用返回 `INVALID_INVITE`。
- 安全：`/api/health` 200 且有请求 ID、不返回密钥；600KB JSON 被代理以 413 `PAYLOAD_TOO_LARGE` 拒绝；未认证访问运营 API 401、受保护页面 307。
- 浏览器 E2E：套餐与额度页、反馈提交、管理员搜索并发放 5 点、余额更新为 45；原注册意图、求职者 CTA、邮箱验证、找回密码/重置登录、移动导航全部保持通过；浏览器无控制台/未捕获错误。
- 分页：测试库批量创建 25 条优化、25 条深析、25 条候选人深析、15 条求职者匹配、8 条面试、10 条招聘方匹配，验证各 API 两页数量正确、ID 不重不漏。
- 岗位编辑事务：直接验证更新 JD 后新增一个 JD 分析版本、旧版本与旧匹配记录保留（77 分与旧 marker 不变）。
- 预算拒绝审计：预算熔断用例断言生成 `ai.budget_denied` 审计记录；清理仍能删除测试数据。
- 人工订单：管理员创建点数包订单、确认到账后用户余额 50；重复确认被 409 拒绝；退款后点数回收、余额回到 50、订单状态 refunded 并写审计。
- 5 个邀请账号彩排：每个账号使用独立邀请码直接注册、上传 DOCX、查看 40 点体验额度、提交反馈；管理员 API 可搜索到每个账号；数据库核对 5 用户/5 简历/5 反馈。
- 灰度回滚：将账号点数清零后，`BILLING_MODE=off` 与 `shadow` 下调用仍成功且不扣点，分别记录 off/shadow 预占并完成结算。
- B1 路由 loading：新增工作台/账号 loading 与 layout 鉴权后，未登录访问 `/job-seekers`、`/recruiters`、`/account`、`/account/plan`、`/account/usage` 仍返回 307 → `/login`。
- 结构化日志：CI 输出已出现带 `requestId`、`feature`、`attempt`、`errorCode` 的 JSON `ai_retry`/`ai_failure` 事件；API 与 AI 日志不包含密钥或简历正文。
- 订单运营面板：`/ops` 已接入订单创建、确认到账和退款界面，通过 TypeScript 与生产构建；其写入操作复用已由 API 测试覆盖的订单接口，但该面板尚无独立浏览器点击 E2E。

### 3.2 真实 DeepSeek 回归（最新结果与历史失败）

**最近一次（第四轮最终代码）**：`pnpm test:live-ai`，日志 `test-results/stage5-round4-invite-live-ai.log`，测试服务器日志 `test-results/server-qa-20261229161046-3aa9ac.log`。**4 个用例全部通过 / 0 失败**：

- 5 个邀请账号彩排（约 84 秒）：管理员创建 5 个绑定邮箱的邀请码；每个账号用邀请码通过公开注册接口注册、上传 DOCX、完成真实 DeepSeek 简历诊断、额度从 40 扣至 36、提交反馈，且管理员 API 可搜索到账号。5 个账号诊断 Token 分别为 **6,279 / 6,537 / 6,689 / 6,262 / 6,724**。
- 九类功能真实全链路（约 90 秒）通过：招聘方 Token **18,871**、估算 **¥0.0492056**、剩 29 点；求职者 Token **24,098**、估算 **¥0.04713128**、剩 24 点。
- 岗位编辑真实测试（约 16 秒）通过：保存新 JD 后新增分析版本并保留旧版本。
- 求职者真实诊断（约 20 秒）通过：Token **6,298**。

**上一轮（第三轮代码，保留失败证据）**：`test-results/stage5-round3-live-ai-final.log`，**3 个用例中 2 个通过 / 1 个失败**：

- 岗位编辑真实测试通过；
- 求职者真实诊断通过（Token **6,212**）；
- 九类功能全链路在求职者“面试逐题反馈”第 2 题处失败：上游输出连续两次未通过严格结构校验，接口返回 502/`INVALID_OUTPUT`，未保存本次回答、未扣用户点数；用例停止在面试阶段，因此该次没有完整的全链路 Token/点位结论。日志中已有带 `requestId` 的结构化 `ai_retry`/`ai_failure` 事件。

**第二轮代码历史通过记录**：`test-results/stage5-round2-live-ai-final.log`，**3 个用例通过 / 0 失败**：

- 九类功能全链路（约 96.6 秒）：
  - 招聘方 4 次：简历深析、JD 分析、JD 重分析、招聘方匹配；
  - 求职者 9 次：简历优化、岗位匹配、面试出题、5 次逐题反馈、面试总结；
  - 招聘方 Token **21,654**、估算费用 **¥0.05541852**、最终剩余 **29 点**；
  - 求职者 Token **22,160**、估算费用 **¥0.046395**、最终剩余 **24 点**；
  - 招聘方扣 11 点、求职者扣 16 点，与功能点数配置完全一致；`ai_usage_events` 调用/成功数分别 4 与 9。
- 岗位编辑真实测试（约 12.9 秒）：新建 JD 分析后再编辑岗位，接口返回新的标题/部门/招聘人数/原文与结构化画像；历史 JD 分析版本 >= 2，旧版本保留；招聘方最终剩余 36 点（新建 2 + 重分析 2）。
- 求职者真实诊断（约 21.7 秒）：Token **6,659**、剩余 **36 点**（40 - 4）；历史、单条删除、删除业务结果后遥测仍保留、流水结算均通过。

**真实失败记录（保留，不隐藏）：**

- 第一轮阶段测试中，JD 分析与 JD 重新分析曾在不同运行中连续两次返回 `INVALID_OUTPUT`（502），未保存岗位/新版本，用例停止；之后重新运行通过。
- 第二轮代码（分页、岗位编辑、动态输出限制、Webhook）完成后，全链路回归先后两次分别在 JD 分析和 JD 重分析处遇到 `INVALID_OUTPUT`（502），服务端按设计未保存、未扣用户点数；同一轮中岗位编辑真实测试（同样使用 JD 重分析）和真实诊断均通过。随后最终重跑获得 3 个用例全部通过。
- 第三轮代码（B1/B2、订单、结构化日志）完成后，全链路又在面试逐题反馈处遇到 `INVALID_OUTPUT`（502），再次证明模型输出严格校验存在波动；同一轮岗位编辑与诊断通过。不能把“全链路最近一次通过”表述为“每次都会通过”。
- 第四轮代码首轮 `live-ai`（`test-results/stage5-round4-live-ai.log`）的 5 邀请账号彩排、岗位编辑与诊断通过，但九类全链路在 JD 分析处因上游 `INVALID_OUTPUT` 返回 502 而失败。该轮随后加强邀请制彩排并重跑，最终 4/4 全部通过；失败日志仍保留。真实通过结果不代表模型输出已稳定。
- 结论：这是 DeepSeek 模型输出未通过严格 JD 结构校验的波动，不是扣费、迁移或保存逻辑错误；服务端仍保留最多一次安全重试。该不稳定性仍是真实用户可能遇到的体验风险，不能宣称“模型每次都会成功”。

### 3.3 最终生产构建与冒烟

- `pnpm typecheck` 退出码 0；`pnpm build` 成功，当前最终 Build ID **`M0KPElDNloRz9CxS3rFkp`**（日志 `test-results/stage5-round4-final-typecheck.log`、`test-results/stage5-round4-final-build.log`）。
- 前一次构建 `3QPhWY_-W_X2WjDbBHXuy` 上完成过完整生产模式冒烟：`/api/health` 200、`database: ok`；`/`、`/login`、`/register`、`/legal/privacy` 200；`/account/plan`、`/feedback` 未登录 307；无邀请码注册 403 `INVITE_REQUIRED`；未配置 SMTP 时忘记密码 503；未登录运营/商业化 API 401；600KB JSON 413；CSP 无 `unsafe-eval`/`ws:`、`frame-ancestors 'none'`、HSTS/nosniff/DENY/COOP、隐藏 `X-Powered-By`；严格 CSP 下 Chrome 登录/注册/法律页水合与注册访问控制通过。
- 当前最终构建 `M0KPElDNloRz9CxS3rFkp` 上完成的生产冒烟（`test-results/stage5-round4-production-smoke.log`）：`/`、`/login`、`/register`、`/legal/privacy`、`/legal/terms`、`/legal/ai-processing` 均 200；`/job-seekers`、`/job-seekers/resume`、`/recruiters`、`/recruiters/jobs`、`/recruiters/candidates`、`/account`、`/account/plan`、`/account/usage`、`/feedback`、岗位编辑页未登录均 307 → `/login`，`/ops` 307 → `/login?next=/ops`；`/api/health` 200 且数据库 `ok`、带请求 ID；无邀请码注册 403 `INVITE_REQUIRED`；未认证访问 `/api/ops/orders` 401；CSP 生产安全、HSTS 正常、隐藏 `X-Powered-By`。
- 当前代码的确定性浏览器 E2E 5/5 在独立测试服务通过，覆盖套餐/额度/反馈/运营后台与原注册/找回密码/移动导航。未在最终构建上重新做完整登录态生产 HTTPS 浏览器流程；生产 Cookie 为 `Secure`，真实 HTTPS 域名部署后必须补做一次。

### 3.4 脚本与环境校验

- `pnpm config:check` 在本地环境按设计不通过：报告 7 个阻塞项（缺 `APP_ORIGIN`、`SMTP_HOST`、`MAIL_FROM`、`LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL`，数据库指向本地/嵌入式，`TRUST_PROXY_HEADERS` 未显式 true）与 3 个警告（未显式配置商业化/预算）。这说明生产配置尚未完成。
- `pnpm commercial:maintain` 在允许子进程的权限下执行成功，释放 **0 条**过期预占（无数据）；不是失败。
- `admin:grant` 脚本在测试库用临时账号验证：成功写入 `admin_memberships(role=owner,status=active)` 并写审计；验证后已清理测试库临时用户、成员关系与审计记录，测试库恢复 0。
- `smtp:verify` 因未配置真实 SMTP，未向外部发送邮件；只完成了脚本与安全约束（需显式 `--to`、`--confirm`）。真实发信仍需用户提供 SMTP 配置后执行。
- `pnpm backup:drill`：在测试库创建临时用户、反馈、审计、点数流水和遥测样例，备份 25 张表到 JSON，创建临时恢复库执行 001–007 迁移并还原，25 张表计数全部一致；临时恢复库与测试样例均已清理。该脚本不处理非空 `bytea` 简历原文件，生产备份仍需受管数据库二进制/快照方案。
- AI 告警 Webhook：使用本地 HTTP 接收器验证告警脚本在失败率超过阈值时退出码 1，并向 `AI_ALERT_WEBHOOK_URL` 发送最小摘要（窗口、调用数、失败率、估算费用、告警文本）；未发送用户数据。验证用测试库事件与用户已清理。
- 动态输出上限：数据库迁移 007 将 10 个功能的 `max_output_tokens` 与现有服务上限对齐；commercial API 测试断言 enforce 模式下 `interview_answer` 继承上限 **2800**。
- `pnpm ai:reconcile`：业务库与测试库空数据均退出 0（`completedReservations=0`、`mismatchCount=0`）；在测试库临时插入 1 条已结算预占实际成本 ¥0.10、对应遥测估算成本 ¥0.20，脚本报告 `mismatchCount=1`、`diff=-0.10000000` 并退出 1；随后删除样例并复核用户/遥测/预占均为 0。日志：`test-results/stage5-round4-reconcile-business.log`、`stage5-round4-reconcile-test.log`、`stage5-round4-reconcile-mismatch.log`。

### 3.5 数据库最终复核

在最终构建、生产冒烟和真实 AI 测试结束后，用只读脚本核对（不输出连接串密钥；日志 `test-results/stage5-round4-final-db-check.log`）：

- 业务库与测试库均应用迁移 `001`–`007`。
- 业务数据/测试数据表：`users`、`sessions`、`resumes`、`candidates`、`jobs`、`ai_analyses`、`match_records`、`interview_sessions`、`ai_usage_events`、`auth_tokens`、`user_consents`、`user_plan_assignments`、`ai_credit_lots`、`ai_credit_transactions`、`ai_quota_reservations`、`ai_budget_buckets`、`billing_orders`、`admin_memberships`、`audit_logs`、`feedback_submissions`、`beta_invites` 全部为 **0**。
- 种子配置（两库相同）：`plans=1`（`beta_trial`）、`plan_features=10`、`ai_feature_prices=10`。
- 无 `qa+%` / `stage5.%` 遗留账号。
- 未执行重置/清空数据库；未删除 `.data/postgres`；`.env.local` 未在报告中输出。

## 4. 本轮修改与新增文件

### 4.1 页面与 API

- 新增页面：`app/account/plan/page.tsx`、`app/feedback/page.tsx`、`app/ops/page.tsx`、`app/ops/layout.tsx`、`app/error.tsx`、`app/not-found.tsx`、`app/legal/loading.tsx`、`app/recruiters/jobs/[id]/edit/page.tsx`。
- 新增 API：`app/api/account/commercial/route.ts`、`app/api/feedback/route.ts`、`app/api/health/route.ts`、`app/api/ops/users/route.ts`、`app/api/ops/credits/route.ts`、`app/api/ops/feedback/route.ts`、`app/api/ops/invites/route.ts`、`app/api/ops/orders/route.ts`。
- 修改 API：`app/api/auth/register/route.ts`、`app/api/job-seekers/interviews/[id]/route.ts`、岗位 PATCH 支持 `action=edit` 并重新分析、10 个 AI 路由接入 `withAiCharge`；6 个历史/分析 GET 接口支持 `limit/offset`（求职者匹配/面试/优化/深析、招聘方匹配/候选人深析）；新增 `app/api/ops/orders/route.ts`（人工订单 GET/POST/PATCH）；新增 `app/account/layout.tsx` 与工作台/账号 loading。

### 4.2 组件

- 新增：`components/feedback/feedback-form.tsx`、`components/ops/ops-console.tsx`、`components/ops/ops-invites-panel.tsx`、`components/ops/ops-orders-panel.tsx`、`components/hydration-marker.tsx`、`components/workbench/load-more-button.tsx`、`components/workbench/recruiter-job-edit-form.tsx`、`components/workbench/route-loading.tsx`、`components/workbench/pagination-nav.tsx`、`app/job-seekers/loading.tsx`、`app/recruiters/loading.tsx`、`app/account/layout.tsx`。
- 修改：`components/auth/auth-form.tsx`（邀请码字段）、`components/workbench/shell.tsx`（套餐/反馈菜单、移动端焦点圈定）、`components/workbench/seeker-interview-workspace.tsx`（结束本场面试、历史分页）、`components/workbench/seeker-jobs-workspace.tsx`、`seeker-resume-optimizer-workspace.tsx`、`resume-ai-analysis.tsx`、`recruiter-matching-workspace.tsx`、`recruiter-jobs-workspace.tsx`、`recruiter-candidates-board.tsx`、`seeker-resume-workspace.tsx`、`app/layout.tsx` 等。

### 4.3 服务端库与数据层

- 新增：`lib/server/commercial.ts`、`admin.ts`、`audit.ts`、`ops-data.ts`、`invites.ts`、`beta-policy.ts`、`feedback-policy.ts`、`pagination.ts`、`job-input.ts`、`ai-limits.ts`、`orders.ts`、`validation.ts`、`log.ts`。
- 修改：`lib/server/ai-telemetry.ts`（可传入预生成 `requestId`、结构化 AI 日志）、`lib/server/http.ts`（异步错误日志/请求 ID）、`lib/server/auth.ts`（邀请码注册、错误码、账号不存在时等成本 bcrypt 比较）、`lib/auth/types.ts`、`lib/server/request-security.ts`（可信代理、Origin、生产 fail-closed）、`lib/server/interview-data.ts`（放弃面试、分页）、`lib/server/seeker-data.ts`、`lib/server/recruiter-data.ts`、`lib/server/match-data.ts`、`lib/server/job-data.ts`（岗位编辑与 JD 版本事务）、`lib/server/deepseek.ts`（动态最大输出 cap）、`lib/resume-parser/extract-text.ts`、`lib/resume-parser/types.ts`；评分公式文件未改。

### 4.4 迁移、配置与脚本

- 新增迁移：`db/migrations/004_commercial_catalog_and_credit_ledger.sql`、`005_billing_admin_audit_feedback.sql`、`006_append_only_delete_guard.sql`、`007_ai_feature_output_limits.sql`。
- 新增：`proxy.ts`、`.env.production.example`、`scripts/check-production-config.mjs`、`scripts/verify-smtp.mjs`、`scripts/admin-grant.mjs`、`scripts/commercial-maintenance.ts`、`scripts/backup-restore-drill.mjs`、`scripts/ai-reconcile.mjs`。
- 修改：`next.config.ts`（`proxyClientMaxBodySize`）、`package.json`（`admin:grant`、`config:check`、`smtp:verify`、`commercial:maintain`、`backup:drill`、`ai:reconcile`）、`.env.example`（商业化/内测/代理/反馈/Webhook变量）、`scripts/ai-usage-report.mjs`（Webhook 告警）等。

### 4.5 测试

- 新增：`tests/api/commercial.test.ts`、`tests/api/ops.test.ts`、`tests/api/security.test.ts`、`tests/api/pagination.test.ts`、`tests/api/job-edit.test.ts`、`tests/api/orders.test.ts`、`tests/api/rehearsal.test.ts`、`tests/e2e/commercial-ui.test.ts`、`tests/live-ai/jd-edit.test.ts`、`tests/live-ai/beta-rehearsal.test.ts`。
- 修改：`tests/helpers/api.ts`（清理商业化测试数据时显式使用受控删除开关，避免流水/审计遗留；注册辅助支持传入邀请码）、`tests/e2e/first-run.test.ts`（水合等待）、`tests/live-ai/seeker-diagnosis.test.ts` 与 `tests/live-ai/end-to-end-observability.test.ts`（真实扣点与余额断言）。

### 4.6 文档

- 新增：`docs/stage5-review-and-plan.md`、`docs/stage5-deployment-runbook.md`、本报告。
- 修改：`README.md`。

## 5. 尚未完成与明确风险

### 5.1 未完成的计划项

- **P0**：37 项全部完成，无部分完成或未开始项。H6 的完成依据是测试库备份恢复逻辑演练、off/shadow 回滚测试、5 个邀请账号真实 AI 彩排、最终回归/构建/生产冒烟与报告；未在受管 PostgreSQL/真实 HTTPS 环境做生产级恢复/回滚，也未吸收外部真实用户，这些属于生产上线前外部依赖，不在本机可独自完成的 P0 验收范围内。
- **P1 部分完成**：B5 触控/对比度/完整键盘；D4 待支付订单取消/关闭；D5 部分退款/冲正与异常订单处理；E4 价格版本切换/成本估算校准；F3 全部路由的严格 UUID/枚举、统一错误与账号枚举收尾。
- **P1 未开始**：F4 分布式限流；F8 用户数据导出与注销时财务/审计最小化留存；F9 管理员二次认证/MFA；G5 第一方漏斗事件。G2 反馈后台已完成。
- **P2**：D8 在线支付网关；未实现，未展示假支付。
- 运营后台已有订单人工创建、确认到账与退款 UI；仍没有套餐/价格编辑 UI、待支付订单取消、部分退款/冲正、发票/收据；默认套餐和价格为数据库种子/手工运维范围。

### 5.2 仍需生产安全加固

- 限流仍是单进程内存；没有 Redis/网关分布式限流。
- 上传/解析没有进程隔离/病毒扫描；DOCX 做了 ZIP 资源校验，但 PDF/解析库仍与服务同进程。
- 生产请求体边界依赖 `Content-Length` 早拒绝 + Next 12MB 流式缓冲上限；没有在路由层对所有 chunked JSON 再做 512KB 复检。
- 管理员无 MFA/二次认证；没有完整登录失败锁定、异常登录通知、持久化安全事件审计。
- 没有用户数据导出工作台；注销时财务/审计记录的最小化留存与隐私文本更新尚未落实（P1 F8）。
- 仅完成测试库 JSON 逻辑备份恢复演练；没有生产受管数据库自动备份/时间点恢复演练、密钥轮换、生产监控告警平台与公网渗透/压力测试。
- AI 输出偶尔未通过结构校验；真实回归多次出现 JD 输出校验失败后重跑成功，失败按设计不保存、不扣用户点数，但会影响用户当次体验。
- 5 个邀请彩排账号是本地测试账号，由真实邀请码、真实 HTTP 流程和真实 DeepSeek 驱动，但不是外部真实用户；没有实际招募、通知或运营外部内测用户。

## 6. 需要用户手动配置

1. **SMTP**：真实服务商、账号、应用密码、发件地址、端口/TLS、发件域名 SPF/DKIM/DMARC。配置后执行 `pnpm smtp:verify -- --to <真实收件邮箱> --confirm`，再在浏览器完成注册验证/找回密码全流程。
2. **域名与 HTTPS**：购买/解析正式域名，配置 TLS、反向代理、覆盖 `X-Forwarded-*`/Host，并设置 `APP_ORIGIN`；只有代理可信时才设 `TRUST_PROXY_HEADERS=true`。
3. **受管 PostgreSQL**：迁移、SSL、备份与独立恢复演练；不要继续使用本地嵌入库。
4. **法律与主体**：`LEGAL_OPERATOR_NAME`、`LEGAL_CONTACT_EMAIL`，法务审核用户协议、隐私政策、AI 数据处理授权，更新计费/反馈/财务留存相关告知。
5. **套餐与价格决策**：正式免费额度、功能点数、套餐价格、有效期、退款规则、人工到账流程；当前 40 点/月只是内测默认值。正式价格与权益需运营负责人确认后发布。
6. **管理员名单**：注册受控账号后执行 `pnpm admin:grant -- <email> owner|admin|support`；限制人员并妥善保管账号。
7. **DeepSeek 预算/告警**：配置 `AI_GLOBAL_DAILY_BUDGET_CNY`、`AI_USER_DAILY_BUDGET_CNY` 与 `AI_ALERT_*`，建立预算/余额监控。
8. **支付**：如要真实收费，需商户主体、支付渠道/结算、退款/发票和合规材料后另行接入；当前不要承诺在线支付。
9. **内测运营**：生成邀请码、发放体验点数、收集 `/feedback` 并在 `/ops` 处理；内测用户需被明确告知当前限制与数据使用方式。

## 7. 内测条件结论

- **现在可以做**：本地开发/受控演示、内部技术验证、邀请码与点数/反馈/运营后台演练（使用测试库或严格清理的临时账号）。本机开发服务已恢复；业务库只保留默认内测套餐配置，无真实用户数据。
- **还不能直接做**：面向真实外部用户的正式邀请制内测或公开生产。P0 37/37 已完成，但真实 SMTP、正式域名/HTTPS、受管数据库与法律主体配置仍未完成；P1 还有部分退款/冲正、分布式限流、数据导出、管理员 MFA、第一方漏斗等未完成项；这些属于上线阻塞而不是可选装饰。
- **建议下一步**：推进 D4 取消订单、D5 部分退款/冲正与异常订单处理、E4 价格校准、F3/F4/F8/F9、G5 等 P1；完成 SMTP/法律/HTTPS/受管数据库/备份配置；在最终生产 HTTPS 环境做一次登录后全流程、真实邮件、外部小范围内测与回滚演练；再开放明确限制、人工监督的邀请制内测。

## 8. 过程说明

- 测试中的临时账号、点数、流水、反馈、邀请码、管理员成员和审计记录均通过测试清理流程删除；验证脚本产生的测试库临时管理员已单独清理。
- 真实 AI 失败日志、最终通过日志与构建日志均保留在 `test-results/`（已 gitignore），便于复核。
- 本机没有 Git，无法提供 `git diff`；本报告与变更清单基于真实文件、测试和生产构建产物。
