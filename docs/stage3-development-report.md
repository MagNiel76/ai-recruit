# AI Recruit 第三阶段开发报告

| 项目 | 内容 |
|---|---|
| 报告名称 | AI Recruit 第三阶段产品基础设施开发与验收报告 |
| 报告日期 | 2026-12-29 |
| 阶段目标 | 在既有双端功能上补齐账号自服务、历史记录管理、同源保护、安全响应头与基础限流，并用真实账号、数据库、DeepSeek 和浏览器回归验证 |
| 最终构建 | Next.js 16.5.3 生产构建，Build ID `YH-hx5Rr-k8TkemPOXJ19` |
| 验收方式 | 本地真实 PostgreSQL 19、真实 DeepSeek `deepseek-flash`、真实 PDF/DOCX、原生 Chrome 桌面/平板/手机视口 |
| 当前结论 | **受控小范围技术内测：有条件可行；公开注册与正式生产上线：尚不具备条件** |

> 本报告记录的是实际完成并实际测试的结果，不是上线批准书。测试账号、测试简历、测试岗位、AI 结果和登录会话在验收后均已删除；数据库只保留迁移记录。

## 结论摘要

1. **第三阶段计划内的产品基础设施已完成**：账号资料、修改密码、自助注销、双向历史查询与逐条删除、同源写请求保护、基础限流、安全响应头和错误处理均已接入页面与 API。
2. **没有推倒重建**：继续复用原有 Next.js App Router、PostgreSQL 数据层、DeepSeek 服务端调用、匹配评分规则、上传解析和双端工作台。
3. **真实 AI 已验证**：DeepSeek 余额可用；招聘方匹配此前因余额阻断的 `A-01` 已通过两次真实调用关闭；本次没有再出现 402 或余额不足。
4. **真实浏览器已验证**：桌面、平板、手机共 65 项检查通过，19 张截图，页面未捕获异常 0、控制台错误 0、未预期 4xx/5xx 为 0。
5. **已知非阻塞现象**：一次带目标岗位的真实简历优化返回 502 `AI_INVALID_RESPONSE`，系统按“不新增事实/结构校验”拒绝保存；完全相同的真实重试返回 201 并保存 8 处优化。说明上游输出存在偶发不确定性，当前由严格校验拦截并允许用户重试，没有自动重试。
6. **不能直接公开上线**：仍缺邮箱验证、密码找回、正式隐私/授权文本、受管数据库与备份恢复、HTTPS 托管、密钥管理、监控告警、分布式限流和独立安全/合规评估。

## 1. 已完成的功能

### 1.1 账号与资料

- 新增 `/account` “账号与资料”页面，可从工作台右上角个人信息菜单进入。
- 个人资料：可看只读邮箱，修改姓名、招聘方公司/团队、职位或求职方向；招聘方必须保留公司/团队；修改后数据库持久化、顶栏姓名同步刷新。
- 修改密码：校验当前密码和新密码；新密码符合长度与字节限制；成功后当前设备会话保留，其他设备会话立即失效；旧密码不能再登录。
- 注销账号：要求当前密码、风险确认勾选和原生二次确认；成功后清除 Cookie、立即跳转公共首页，账号资料、会话、简历、分析、匹配和面试等关联数据通过 PostgreSQL 外键级联删除。
- 写接口统一限制到当前登录用户，不能通过请求体修改角色、邮箱或其他账号资料。

### 1.2 历史记录与逐条删除

| 对象 | 历史查看 | 单条删除 | 保留策略 |
|---|---|---|---|
| 招聘方候选人 AI 深析 | 候选页显示多次版本，可切换到较旧记录并显示“正在查看历史版本” | 可删除单条旧版本，删除当前查看项后回到最新或剩余记录 | 不删除候选人、原简历与匹配 |
| 招聘方 JD 分析 | 岗位页显示多个分析版本，可切换旧画像并“恢复最新版本” | 不提供单条 JD 删除入口 | 岗位删除时级联清理该岗位的历史分析 |
| 招聘方人岗匹配 | 列表可回看此前保存的完整依据、维度分和证据 | 可删除单条匹配 | 不影响候选人、岗位和简历 |
| 求职者简历优化 | 同一份简历的多次优化结果可切换查看 | 可删除单条优化历史 | 不影响原简历 |
| 求职者目标岗位匹配 | 历史记录可切换回看 | 可删除单条目标岗位匹配 | 不影响原简历 |
| 求职者模拟面试 | 可查看题目、逐题回答、四维反馈与总结历史 | 可删除整场面试及回答/总结 | 删除当前场次后回到新建面试表单 |

后端同时补齐了归属校验、历史排序、删除影响行判断和 404 处理；跨账号对同类资源的历史查询或删除不会越权。

### 1.3 安全基础设施

- **同源写请求保护**：所有 `POST / PUT / PATCH / DELETE` 业务 API 在进入业务逻辑前校验 `Origin`、`Referer`、`Sec-Fetch-Site`，无来源、跨站来源或不安全跨站请求返回 403。静态审计确认 26 个包含写方法的 API 路由文件全部接入。
- **基础限流**：登录、注册、资料修改、修改密码、注销、AI 调用、上传及部分新增删除接口加入按 IP、邮箱或用户维度的窗口限流；429 返回 `RATE_LIMITED` 和 `Retry-After`。
- **安全响应头**：全局设置 CSP、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy`、`Permissions-Policy`、`Cross-Origin-Opener-Policy`；生产构建额外启用 HSTS，并关闭 `X-Powered-By`。
- **开发/生产 CSP 分流**：开发模式保留 Next.js 热更新需要的 `unsafe-eval` 与 `ws/wss`；生产 CSP 不含这些开发放行项。
- **错误处理**：限流与来源错误复用统一 JSON 错误结构，避免把内部错误、数据库连接串或 API Key 返回给客户端。

### 1.4 原功能保留与联动

- 原注册、登录、退出、双端角色隔离、文件上传解析、简历深析、JD 分析、五维匹配、评分规则、简历优化、模拟面试和下载功能继续可用。
- 原规则版本仍为 `weighted-evidence-v1`，评分权重、状态计分和综合分公式未变。
- 新增历史界面复用现有结果组件，不替换原 AI 结果的数据结构；JD 历史读取失败时保留当前画像并显示错误，不覆盖数据库最新版本。
- 历史记录读取与删除均按 `owner_id` 隔离；删除失败时界面保留原记录并显示错误提示。

## 2. 修改和新增的文件

### 2.1 新增产品源码

**安全与接口**

- `lib/server/request-security.ts`
- `app/api/auth/profile/route.ts`
- `app/api/auth/password/route.ts`
- `app/api/auth/account/route.ts`
- `app/api/recruiters/candidates/[id]/analyses/route.ts`
- `app/api/recruiters/candidates/[id]/analyses/[analysisId]/route.ts`
- `app/api/recruiters/jobs/[id]/analyses/route.ts`
- `app/api/recruiters/matches/[id]/route.ts`
- `app/api/job-seekers/matches/[id]/route.ts`
- `app/api/job-seekers/resume-optimizer/[id]/route.ts`

**页面与组件**

- `app/account/page.tsx`
- `components/account/account-settings.tsx`

### 2.2 修改的现有文件

**配置与认证**

- `next.config.ts`
- `.env.example`
- `lib/server/http.ts`
- `lib/auth/types.ts`
- `lib/server/auth.ts`
- `app/api/auth/register/route.ts`
- `app/api/auth/login/route.ts`
- `app/api/auth/logout/route.ts`

**招聘方 API**

- `app/api/recruiters/jobs/route.ts`
- `app/api/recruiters/jobs/[id]/route.ts`
- `app/api/recruiters/jobs/[id]/analyze/route.ts`
- `app/api/recruiters/candidates/[id]/route.ts`
- `app/api/recruiters/matches/route.ts`
- `app/api/recruiters/resumes/import/route.ts`
- `app/api/recruiters/resume-parser/route.ts`
- `app/api/recruiters/resume-deep-analysis/route.ts`

**求职者 API**

- `app/api/job-seekers/resumes/route.ts`
- `app/api/job-seekers/resumes/[id]/route.ts`
- `app/api/job-seekers/resume-optimizer/route.ts`
- `app/api/job-seekers/matches/route.ts`
- `app/api/job-seekers/interviews/route.ts`
- `app/api/job-seekers/interviews/[id]/route.ts`
- `app/api/job-seekers/interviews/[id]/answers/route.ts`
- `app/api/job-seekers/interviews/[id]/summary/route.ts`

**数据层与类型**

- `lib/server/seeker-data.ts`
- `lib/server/match-data.ts`
- `lib/server/interview-data.ts`
- `lib/server/job-data.ts`
- `lib/server/recruiter-data.ts`
- `lib/recruiters/types.ts`
- `lib/resume-ai/types.ts`

**工作台界面**

- `components/workbench/shell.tsx`
- `components/workbench/seeker-resume-optimizer-workspace.tsx`
- `components/workbench/seeker-jobs-workspace.tsx`
- `components/workbench/seeker-interview-workspace.tsx`
- `components/workbench/recruiter-matching-workspace.tsx`
- `components/workbench/resume-ai-analysis.tsx`
- `components/workbench/recruiter-jobs-workspace.tsx`
- `app/job-seekers/resume-optimizer/page.tsx`
- `app/recruiters/candidates/[id]/page.tsx`

### 2.3 文档与验收证据

- 新增本报告：`docs/stage3-development-report.md`
- 更新说明文档：`README.md`
- 新增第三阶段截图目录：`docs/stage3-previews/`，共 19 张；原 `docs/previews/` 的 24 张历史截图保持不变，避免破坏既有引用和计数。
- 第三阶段验收临时脚本、Cookie 文件、测试状态和日志位于临时验收目录，验收后已删除，不进入产品交付。

## 3. 数据库实际情况

数据库为本地真实 PostgreSQL 19 实例（`127.0.0.1:55432/ai_recruit`），第三阶段未修改迁移文件，也未新建或删除业务表。迁移记录 `schema_migrations` 保持 1。

以下计数是实际查询结果：

| 时点 | users | sessions | resumes | candidates | jobs | ai_analyses | match_records | interview_sessions | schema_migrations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 第三阶段开始前 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| API 阶段首轮结束（定向优化重试前） | 5 | 6 | 3 | 1 | 1 | 5 | 4 | 1 | 1 |
| 浏览器阶段结束、最终清理前 | 4 | 5 | 2 | 1 | 1 | 4 | 2 | 0 | 1 |
| 最终清理后 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |

说明：

- API 阶段创建了 6 个测试账号；其中 1 个通过 API 注销，注销后用户、会话和 1 条简历均从数据库消失。
- 定向优化真实重试又新增 1 条优化记录；随后浏览器阶段删除 1 条旧深析、1 条旧优化、2 条匹配和 1 场面试。
- 浏览器阶段通过 UI 注销另一个账号；数据库中该用户、会话和简历计数均为 0。
- `ai_analyses` 在 API 首轮结束时包含 `resume_deep` 2 条、`jd_analysis` 2 条、`resume_optimization` 1 条；无模拟数据、无预置候选人/岗位。
- 最终所有业务表清零，`.data/postgres`、`.env.local` 和迁移记录均保留；没有删除 schema，也没有重置数据库目录。

## 4. 真实测试结果

### 4.1 检查总览

| 检查 | 结果 | 说明 |
|---|---|---|
| `pnpm typecheck` | 通过 | 退出码 0，最终代码状态 |
| `pnpm build` | 通过 | 生产构建成功，所有新增页面与 API 路由进入产物 |
| API 自动断言 | 93 项：91 通过、2 失败 | 2 项失败来自同一个真实 AI 响应：定向优化首次返回 502 `AI_INVALID_RESPONSE`，因此优化历史暂时只有 1 条 |
| 定向优化同参数真实重试 | 通过 | DeepSeek 返回 201、8 处优化并保存；随后 GET 历史为 2 条，补齐首轮那 2 项失败条件 |
| 浏览器回归 | 65 项通过、0 失败 | 19 张截图、19 次横向溢出检查；页面异常、控制台错误、未预期 API 错误均为 0 |
| 生产响应头 | 通过 | CSP 生产版不含 `unsafe-eval`/`ws:`；HSTS 出现；其余安全头齐全；`X-Powered-By` 为空 |
| 生产浏览器冒烟 | 6 项通过 | 严格 CSP 下页面完成水合、登录失败反馈、客户端路由跳转；唯一控制台错误是故意用错密码产生的 401 |
| 数据库清理复核 | 通过 | 9 张业务/迁移表中，除 `schema_migrations=1` 外全部为 0 |

### 4.2 真实 DeepSeek 调用

测试结束查询 DeepSeek 余额接口：`is_available=true`，币种 CNY，总余额 **25.88**（全部为充值余额）。本月测试期间没有再用模拟数据替代 AI。

| 调用 | 次数/结果 |
|---|---|
| 招聘方候选人深析 | 2 次均成功并保存；分别消耗 6,272 与 6,073 Token |
| 招聘方 JD 分析 | 新建与重新分析各 1 次成功；每次生成一个独立快照，历史接口返回 2 条 |
| 招聘方人岗匹配 | 2 次均成功并保存：**51 分 / low**，**47 分 / low**；分别有 7、5 条差距，每条差距都有独立的 `verificationSuggestion` 与 `improvementSuggestion` |
| 求职者简历优化 | 最终有 2 条成功记录，均为 8 处表达优化；其中定向优化首次遇上游输出校验拒绝，同参数重试成功 |
| 求职者目标岗位匹配 | 2 次成功：**89 分 / strong**（高级数据分析师）、**84 分 / good**（商业数据分析师），均有 4 条差距及两类建议 |
| 模拟面试 | 1 次出题成功得到 5 题；5 次逐题分析成功（34、35、35、46、18 分）；总结成功，总分 **42**，会话状态 `completed` |

评分不是模型直接给的：两次招聘方匹配和两次求职者匹配均由验收脚本重新读取五维判断、状态计数、权重和规则版本，独立复算后与保存分数一致。全部差距的 `verificationSuggestion` 与 `improvementSuggestion` 非空校验通过。

**对 `A-01` 的关闭：** 第二轮因 DeepSeek 余额不足而未能完成的“招聘方新结构匹配”，本轮已用真实余额成功执行两次，并完成历史读取、字段校验和删除，未再出现余额不足。这个外部测试阻断可以关闭。

**关于首次 502：** 该调用未保存不完整结果，错误界面允许重试；完全相同的参数随后成功。当前结论是上游输出不符合事实/结构约束的偶发现象，而不是余额或数据库故障；但说明大模型输出仍存在不稳定性，正式使用时应保留人工重试和内容复核，不应承诺 100% 一次成功。

### 4.3 账号、安全与文件测试

- 无 `Origin` 的写请求返回 403 `ORIGIN_REQUIRED`；跨站 `Origin`、跨站 `Sec-Fetch-Site` 返回 403 `CROSS_SITE_REQUEST`；同源登录/退出成功。
- 对同一假邮箱连续登录失败 15 次返回 401，第 16 次返回 429 和 `Retry-After`。
- 修改密码后当前会话仍有效，另一个已登录会话立即变为 401；旧密码登录失败，新密码登录成功。
- 注销账号时跨站请求被拒绝、错误密码返回 400 且账号保留；正确密码注销后旧 Cookie 失效、旧密码无法登录，数据库用户/会话/简历级联为 0。
- 真实 PDF 与 DOCX 均可上传解析、保存并受控下载；伪装的无效 PDF 返回 415 `INVALID_FILE_SIGNATURE` 且候选人数不变。
- 求职者与招聘方 Cookie 不能互相读取对方文件；其他求职者/招聘方读取不属于自己的简历详情、文件或候选人详情返回 404。
- 开发与生产页面均返回预期安全响应头；生产下的会话 Cookie 实测包含 `HttpOnly`、`SameSite=Lax`、`Secure`、`Path=/`。

### 4.4 真实浏览器回归

- 桌面 1440×1000：首页、登录、注册、账号页、简历优化历史、求职者匹配历史、模拟面试历史、招聘方账号页、候选人 AI 深析历史、JD 历史与恢复、招聘方匹配历史。
- 手机 390×844（2× DPR）：首页、登录、账号页、优化历史、匹配历史、招聘方账号、候选人深析、JD 历史。
- 平板 768×1024：招聘方账号页、候选人深析历史。
- 所有上述页面横向溢出检查通过；个人资料修改、刷新持久化、切换历史版本、原生确认框删除、JD 恢复最新版本、改密、注销后 Cookie 清除和数据库级联删除均真实执行。
- 未捕获页面异常 0、控制台错误 0、未预期 4xx/5xx API 响应 0。
- 生产浏览器冒烟中，严格 CSP 未阻断 Next.js 水合、同源登录请求或注册页跳转；唯一控制台错误是故意触发错误密码产生的 401，属于预期负向用例。

### 4.5 第三阶段截图

下列截图来自本地真实运行页面，账号、邮箱、简历、岗位和结果均为验收时使用的虚构资料；截图保留为静态证据，测试数据已经删除。

**桌面**

![求职者账号页](stage3-previews/stage3-desktop-seeker-account.png)

![简历优化历史](stage3-previews/stage3-desktop-seeker-optimizer-history.png)

![候选人 AI 深析历史](stage3-previews/stage3-desktop-recruiter-candidate-history.png)

![JD 历史版本](stage3-previews/stage3-desktop-recruiter-jd-history.png)

**手机**

![手机端求职者账号页](stage3-previews/stage3-mobile-seeker-account.png)

![手机端候选人 AI 深析历史](stage3-previews/stage3-mobile-recruiter-candidate.png)

完整 19 张截图位于 `docs/stage3-previews/`。

## 5. 尚未完成的事项

以下事项不属于“功能没写”，而是正式上线前仍需补齐的产品、法务或运维条件：

1. **邮箱验证与密码找回**：当前注册后直接可用，没有邮箱验证、验证码、邀请制、密码找回或 MFA；邮箱仍是账号找回的唯一联系字段。
2. **正式隐私与授权文本**：没有内置隐私政策、用户协议、候选人处理授权、AI 处理告知、同意记录、数据保留期限和数据主体导出/删除请求工作流。
3. **生产数据库与容灾**：当前使用本地 embedded PostgreSQL；尚无受管数据库、自动备份、恢复演练、磁盘加密、审计日志和密钥轮换。
4. **生产托管与传输安全**：尚未部署到受管公网环境；生产 HSTS 和 Secure Cookie 只有在正确配置 HTTPS 的域名下才有完整意义。
5. **分布式限流与可信代理**：限流是单进程内存 Map，多实例部署会分桶；`x-forwarded-for`、`x-real-ip` 和 Host/Proto 相关头必须由可信反向代理重写；多实例需 Redis 或网关统一限流。
6. **监控、告警与费用控制**：没有生产错误追踪、日志采集、AI 失败率告警、预算/配额上限或自动重试；本次定向优化已证明模型输出偶发不合格，需人工重试与监控。
7. **独立安全与合规评估**：未做渗透测试、压力测试、灾难恢复演练、公平性审计、招聘合规审查或第三方数据处理协议签署。
8. **文件安全**：只做了扩展名、MIME、签名、大小、页数等校验；没有病毒扫描、zip-bomb 防护或独立解析沙箱；不支持扫描版 PDF OCR、旧 `.doc`、图片或压缩包。
9. **组织与协作**：账号是单用户数据空间，没有企业组织、团队成员、管理员后台或角色细分；也没有公开职位广场、投递、消息和面试日程。
10. **持久化自动化回归**：本次验收脚本为临时脚本，已清理；仓库还没有可在 CI 中持续运行的 API/浏览器回归套件和测试数据工厂。

## 6. 需要用户手动操作的事项

用户不需要手动添加测试数据；测试账号与结果已经清理。面向下一步内测或上线，需要用户侧准备或决定：

1. **决定内测范围**：只邀请少量已知测试者，还是允许公开注册；建议先做单实例、邀请制、受控小范围内测。
2. **准备 DeepSeek 额度与预算**：当前 API 余额可用（验收时 CNY 25.88，充值余额）；后续应设置费用提醒/预算，避免上游余额不足再次阻断 AI。Key 只放在服务端环境变量或密钥管理系统。
3. **准备托管环境**：域名、HTTPS、受管 PostgreSQL、持久化磁盘、备份策略和访问控制；如果部署在反向代理后，配置 `APP_ORIGIN`，并在代理层覆盖 `X-Forwarded-For`、`X-Real-IP`、Host 与协议头。
4. **准备生产环境变量**：`DEEPSEEK_API_KEY`、`DATABASE_URL`，按部署情况设置 `APP_ORIGIN`；不要提交 `.env.local`，不要把 Key 放进前端或截图。
5. **准备法务与隐私文本**：隐私政策、用户协议、AI 处理说明、候选人授权/告知、跨境或第三方处理条款、保留与删除规则；在真实用户上传简历前完成必要授权。
6. **确定邮箱能力**：若内测前必须支持邮箱验证或找回密码，需要先选定邮件服务并完成域名配置；当前产品暂不具备这项能力。
7. **安排运维与应急**：至少明确数据库备份、密钥轮换、异常告警、DeepSeek 余额告警和用户数据删除请求的处理负责人。

## 7. 当前是否具备真实用户内测条件

| 场景 | 结论 | 条件 |
|---|---|---|
| 当前本地环境的小范围技术内测 | **可以有条件开展** | 单实例、已知受邀用户、非公开注册、测试者知情并同意将简历文本发送给 DeepSeek、敏感资料先脱敏、测试者知道这是内测产品 |
| 受管服务器上的封闭内测 | **补齐部署条件后可行** | 需要 HTTPS、受管 PostgreSQL、备份、密钥管理、可信代理、单实例或统一限流；同时完成隐私/授权告知 |
| 公开注册或正式生产上线 | **不具备条件** | 还缺邮箱验证/找回、完整隐私与授权体系、正式运维与监控、独立安全和合规评估 |

**最终判断：** 第三阶段的账号安全、数据隔离、历史管理、删除能力、核心 AI 链路和响应式界面已经足以支撑“受控小范围真实用户技术内测”。但产品仍不是可公开运营的成熟生产系统；请不要将本报告的通过结果理解为安全、隐私或公平性已经通过专业审计。
