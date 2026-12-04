# TravelWise 作品集化：访客试用沙盒 + 案例页 + 使用统计（A 阶段）

日期：2026-12-04 · 状态：草稿，待 Owner 确认

## 1. 背景与目的

TravelWise 原本是 Owner 自用的锦江荟优惠/积分/订房决策工具（V1–V1.3，见 `PROJECT_STATUS.md`）。截至 2026-10-29 生产上 Owner 个人数据全部为 0，内容只有锦江 2 项活动、2 篇指南，自用价值没有被验证。

Owner 决定把它转成**求职作品集主项目，面向业务类岗位，中文**，并长期做大：

- **A 阶段（本设计）**：陌生人不注册就能进入自己的临时试用空间，真实操作比价、积分账本、计算器；配一页案例故事；记录匿名使用数据，用真实漏斗支撑面试叙事。
- **B 阶段（以后，不在本设计内）**：开放真实注册，访客可“转正”。是否做 B 由 A 上线后的使用数据决定。

业务岗面试官要看的是“发现问题 → 拆解 → 取舍 → 用数据验证”，很少深入点页面、不看代码。所以 A 阶段的优先级是：**零门槛试用 > 案例故事 > 真实数据 > 新功能**。

## 2. 目标 / 非目标 / 反目标

**目标**
1. 访客在首页点“立即试用（无需注册）”，3 秒内进入自己的沙盒，看到预置示例数据，并能完成“录入/导入报价 → 看到比价结论”的完整链路。
2. 不同访客的数据互相不可见；24 小时后自动删除。
3. `/case` 案例页讲清楚问题、拆解、关键取舍、结果、复盘。
4. 后台 `/admin/analytics` 展示访客漏斗和按日趋势，数据匿名。
5. 首页重排：通用工具（比价、积分、计算器）为主角，锦江情报降为“情报系统示例”。

**非目标（这次不做）**
- 注册、登录、找回密码、邮件发送（B 阶段）。
- 英文/双语界面。
- 锦江以外的会员体系内容；AI 智能录入（V1.1-B 仍 BLOCKED）。
- 改动雷达、内容审核发布流程。

**反目标（即使功能能跑，出现就算失败）**
- 清理任务删除或改动任何非访客（Owner）数据。
- 一个访客能读到或改到另一个访客或 Owner 的数据。
- 访客能进入 `/admin`、上传文件、触发雷达或任何外部请求。
- 访客流量拖垮同机的 Blue Room（VPS 2 vCPU / 4 GB 共用）。
- 案例页出现编造的数字或夸大的结果。

## 3. 约束

- 技术栈不变：Next.js 16.4.3 App Router、React 19.3、PostgreSQL 17 + Drizzle、Auth.js v5 Credentials（只用于管理员）、Vitest、Playwright。不引入新依赖，除非实施者能说明现有依赖做不到。
- 迁移只能增量（加列/加表/加约束）；生产禁止 seed、DROP、盲目 down migration（见 `docs/operations/` 现有规则）。
- 生产部署需 Owner 单独授权；本设计只覆盖本地开发、测试和发布包准备。生产当前跑 V1.2，A 阶段的发布会连带 V1.3（迁移 0012）一起上线。
- VPS 资源：Node 进程 `MemoryMax=512M`，与 Blue Room 共机。
- 现有个人数据隔离：`owners` 表（`auth_subject` 唯一）。12 个外键直接引用 `owners.id`（11 张个人表 + `audit_logs.actor_owner_id`），另有多条 `(…_id, owner_id)` 复合外键（如 `point_batches` 的 `batch_wallet_owner_fk`、`action_wallet_owner_fk`、`point_tx_wallet_owner_fk`、`task_*_owner_fk`、`reward_*_owner_fk`），全部为 NO ACTION；唯一已有的 CASCADE 是 `booking_quotes.booking_plan_id`。迁移中无触发器。
- 当前 `src/modules/personal/auth.ts` 的 `getOwner()` 把“管理员会话 = 唯一 Owner”。所有个人 API（`src/app/api/personal/*`，经 `_shared.ts` 的 `ownerApi()`）和 `/me` 页面都走 `requireOwner()`/`getOwner()`，个人模块内没有直接调用 `getAdmin()`。个人操作是 Route Handler + 前端 fetch，不是 Server Action。

## 4. 方案比较（已选 ①）

| 方案 | 做法 | 取舍 |
|---|---|---|
| **① 生产库内每访客临时身份（选定）** | 点试用 → 新建 `kind=guest`、24h 过期的 owner + 示例数据，签名 Cookie 识别；每小时清理 | 复用现有 owner_id 隔离，改动最小；B 阶段只需“访客转正”。风险集中在清理和权限判断，靠专门测试兜住 |
| ② 独立演示站点 + 共享账号每晚重置 | 第二个部署、第二个库 | 物理隔离最强，但访客互相干扰、VPS 多一个 Node 进程、B 阶段用不上 |
| ③ 浏览器本地沙盒 | 数据存 localStorage，服务端只算 | 服务端零访客数据，但个人模块要前端重写，B 阶段还要迁回，工作量最大 |

使用统计：**自建最小事件表 + 后台漏斗页**，不用第三方（Cloudflare Web Analytics 不支持自定义漏斗；自建本身也是案例素材）。

## 5. 已定设计

### 5.1 身份模型

- `owners` 加列：`kind`（`owner` | `guest`，默认 `owner`）、`expires_at`（timestamptz）。DB CHECK：`kind='guest'` ⇔ `expires_at IS NOT NULL`；访客 `auth_subject` 为 NULL 或带固定 `guest:` 前缀（实施者择一，需保证不与管理员邮箱冲突）。
- 身份解析改为：管理员会话 → 原 Owner（行为不变）；否则有效访客 Cookie → 对应 guest owner（且 DB 中未过期）；否则未登录。
- **访客写操作默认拒绝，只开白名单**（Claude 的决定：改了 `getOwner()` 后所有走 `requireOwner()` 的入口会自动对访客开放，包括证据上传，所以必须反过来做）。实现方式（写计划时根据代码确定）：服务层 32 处内部调用 `requireOwner()` 取当前身份，因此 `requireOwner()`/`getOwner()` 改为返回“Owner 或访客”（带 `kind`），读操作天然只能读到自己的数据；**所有个人写入口都是 `src/app/api/personal/*` Route Handler 且都先调用 `ownerApi()`**，在 `ownerApi()` 加 `allowGuest` 参数、默认 `false`，访客命中未声明 `allowGuest` 的路由一律 403，并用静态测试保证每个个人路由都调用了 `ownerApi()`。白名单：
  - 比价：`/booking`、`/booking/[id]` 及其方案、报价、快速导入 API（**不含**证据上传 `bookings/[id]/evidence`）；
  - 积分：会员资料（`/api/personal/membership`）、积分录入/调整/消耗/到期（`/api/personal/points`）；
  - 计算器：保存/查看/删除方案（`/api/personal/scenarios`）、计算器读取汇总（`/api/personal/summary`）；
  - 提醒：标记已读/完成/忽略（`/api/personal/reminders/[id]`）；
  - 页面：`/me`、`/me/records`、`/booking`、`/booking/[id]` 对访客可见（只显示访客自己的数据；积分录入表单在 `/me/records`）。
  - 其余个人写操作（活动参与 actions、任务 tasks、奖励到账/兑现 rewards、资格核对 qualification、机会确认 opportunities、证据上传/读取）对访客返回 403，提示“试用版未开放此功能，可看案例页了解”，页面按钮保持不变、点击后显示这条提示。
- 未登录访客访问 `/me`、`/me/records`、`/booking*` 时，重定向到首页试用入口（`/#try`），不再跳到管理员登录页。
- 管理员专属能力（`/admin/*`、雷达、内容发布、AI 录入、证据上传）访客一律拒绝。
- **管理员已登录时**：首页“立即试用”按钮改为提示“你已以管理员登录，请在无痕窗口中试用”，不进入沙盒，避免演示时露出真实数据（Claude 的决定）。

### 5.2 访客 Cookie

- httpOnly、Secure（生产）、SameSite=Lax、Path=/，有效期与 `expires_at` 一致（24h）。
- 内容为访客 owner id + 过期时间，用服务端密钥 HMAC 签名（可从 `AUTH_SECRET` 派生专用子密钥，或新增 `GUEST_COOKIE_SECRET`；实施者择一并写进 `.env.example`）。
- 服务端每次都同时校验签名和 DB 中的 `kind`/`expires_at`，Cookie 有效但 DB 行已删除 → 视为未登录。
- 页面顶部常驻条：“你正在试用，数据将在 X 小时后删除 · 重新开始”。“重新开始”= 作废当前访客并新建一个。

### 5.3 示例数据

新建访客时在同一事务内生成，全部明确标注“示例”：

- 一个锦江荟会员钱包（等级、等级到期日）。
- 3–4 个积分批次，其中 1 个 30 天内到期（触发到期提醒）。
- 1 个酒店比价方案，含 3 条报价：2 条严格可比（展示“哪个更划算”）、1 条不可比（展示“为什么不能直接比”）。
- 1 个已保存的计算器方案、2–3 条站内提醒。

示例数据由代码生成（固定模板 + 相对日期），不依赖生产内容；但可以引用已发布的公开活动/规则 id（若存在），不存在时降级为不关联。

### 5.4 限额与防滥用

- 访客禁止：证据截图上传、白名单外的个人能力、任何管理员能力。导入原文沿用现有上限（`importer.ts` 110,000 字符 + `request-security.ts` 128 KiB 请求体）。
- 每访客上限（数值可由实施者调整并写在一个常量文件里）：比价方案 5、每方案报价 20、导入草稿 10、积分批次 30、积分流水 100、保存方案 20。超限返回明确中文提示。提醒由系统根据访客数据生成，不单独限额；白名单外的表访客写不进去，也不需要限额。
- 新建访客限流：按客户端 IP 每小时 5 个；全站同时有效访客上限 300，超过显示“试用名额已满，请稍后再来”。IP 只在内存中用于计数，不落库。实施者需确认生产 nginx 传递的真实客户端 IP 头（`X-Forwarded-For`/`X-Real-IP`），只信任来自 127.0.0.1 的代理头。
- 现有管理员登录限流器（`src/shared/login-attempts.ts`，全局计数）保持不变。

### 5.5 清理

- 新脚本 `npm run guest:cleanup`（模式参照 `scripts/radar-runner.ts`）：删除 `kind='guest' AND expires_at < now()` 的 owner 及其全部个人数据，单事务，每批有上限。
- 删除方式：**脚本内按依赖顺序显式删除**（不改外键为 CASCADE：复合外键会挡住级联，且改外键需要 DROP CONSTRAINT，违反“迁移只增量”）。顺序由实施者从 schema 推出，覆盖全部引用 owner 的表，包括 `audit_logs` 中 `actor_owner_id` 为该访客的行（访客沙盒的审计没有保留价值；Claude 的决定）。**每条 DELETE 都必须通过子查询限定在 `kind='guest' AND expires_at < now()` 的 owner 集合内，且有集成测试证明：同库内 Owner + 多个访客（已过期/未过期）执行清理后，Owner 全部数据（含 `audit_logs`）和未过期访客数据逐表计数不变。**
- `/admin/audit` 默认过滤掉访客产生的审计记录，避免访客流量挤掉 Owner 自己的记录。
- 生产以 systemd timer 每小时运行（新 `travelwise-guest-cleanup.timer`，部署时单独授权）。

### 5.6 使用统计

- 新表 `analytics_events`：`id`、`session_id`（随机 UUID，存在单独的匿名 Cookie，与访客 owner 不关联也可以关联——实施者择一，但不得存 IP、UA 原文、邮箱）、`actor`（`anonymous` | `guest`；管理员会话不记录）、`event`（枚举）、`occurred_at`。保留 180 天，由清理脚本一并删除过期事件。
- 事件枚举（最小集）：`home_view`、`case_view`、`sandbox_start`、`booking_view`、`quote_added`、`quote_import_used`、`comparison_viewed`、`calculator_used`、`points_recorded`、`sandbox_reset`。
- 页面浏览类事件（`home_view`、`case_view`、`booking_view`、`comparison_viewed`）和纯前端操作（`calculator_used`：计算器在前端算，算出结果时记录）通过前端 `navigator.sendBeacon` 到一个轻量 API 记录，以减少爬虫计入；写操作类事件（`sandbox_start`、`quote_added`、`quote_import_used`、`points_recorded`、`sandbox_reset`）在对应 Route Handler 成功后由服务端记录。记录失败不得影响业务操作。事件 API 自身也要限流，且只接受枚举内事件。
- `/admin/analytics`：近 7/30 天漏斗（`home_view → sandbox_start → booking_view → quote_added|quote_import_used → comparison_viewed`）、各步转化率、按日事件数。纯服务端渲染表格即可，不引入图表库。
- 页脚隐私说明：“试用数据 24 小时后删除；匿名统计仅记录功能使用次数，不含个人信息。”

### 5.7 案例页 `/case`

- 静态内容页，公开访问，结构：问题 → 拆解（情报 / 计算 / 个人账本三层）→ 关键取舍（雷达只提醒不自动发布；证据不足不发布，以双十一活动为例；访客沙盒先于注册；金额用整数分计算）→ 结果 → 复盘（功能做多了但自用没跑起来，因此转向）→ 下一步。
- “结果”部分只使用真实数据：上线前写开发事实（版本、测试数量、上线时间），上线后由 Owner 从 `/admin/analytics` 手动更新数字；不得写预估或虚构数字。
- 文案由 Claude 起草、Owner 审定后才发布。

### 5.8 首页与导航

- 首屏：一句问题陈述（如“住酒店，积分到底值多少钱？”）+ 主按钮“立即试用（无需注册）”+ 次按钮“看案例故事”。
- 第二屏：三个通用工具卡片——多渠道比价、积分账本与到期提醒、积分价值计算器。
- 锦江情报区保留，标题改为“情报系统示例：锦江荟”，说明这是“雷达监控 → 人工审核 → 发布”流程的演示。
- 主导航为未登录访客显示“试用”入口；访客会话中显示“我的”“比价”。

## 6. 完成标准

1. `npm run check`、`npm run build`、`npm test`、`npm run test:db`、DEMO E2E、PostgreSQL E2E 全部通过；GitHub Actions 手动触发一次通过。
2. 新增 E2E（桌面 + 手机）：未登录访客从首页点试用 → 看到示例数据 → 新增一条报价 → 看到比价结论；“重新开始”后得到新沙盒。
3. 新增隔离测试：两个访客互相不可见；访客访问 `/admin/*`、证据上传 API、管理员 Server Action、白名单外的每一个个人 API（actions/tasks/rewards/opportunity 写入/records）均被拒；超限提示生效；建访客限流生效。（现有 CI 已包含 PostgreSQL E2E，新 E2E 会在 CI 中执行。）
4. 清理集成测试满足 5.5 的逐表计数要求。
5. `/admin/analytics` 在本地跑完上述 E2E 后显示非零漏斗。
6. 案例页文案经 Owner 审定。
7. 现有管理员 Owner 的全部功能回归不变（现有 E2E 不得新增 SKIP）。

## 7. 上线与回滚（需单独授权，此处只定原则）

- 发布包 = 当前 main（含 V1.3 + A）。先在恢复自生产备份的新库上演练迁移 0012 + A 阶段迁移。
- 新迁移只加列/加表/加约束；旧代码忽略新列，可按现有方式切回 `current` 软链回滚应用。
- 新增 `travelwise-guest-cleanup.timer`；Blue Room、HY2 不动。
- 部署前先只读查看生产 nginx 中 TravelWise 站点的 `limit_req`/`limit_conn` 阈值（Phase 6B 报告只记录“有”，没记数值）。若阈值低到会拦住“导入 + 逐条保存报价”，需单独提出 nginx 调整方案并授权；否则 nginx 不动。
- 上线后观察 24 小时：Node 内存、访客数、清理日志。

## 8. 留给实施者的事项

- 5.1 访客 `auth_subject` 的取值方式；5.2 签名密钥来源；5.5 删除顺序；5.6 analytics 会话是否关联访客 owner。各自选择后写进实现说明。
- 5.4 各限额的具体数值（给了默认值）。
- 示例数据的具体酒店名、价格、渠道名（使用明显的示例值，不冒充真实报价）。
- 首页和案例页的视觉细节沿用现有设计系统（`docs/ui-acceptance.md`）。
