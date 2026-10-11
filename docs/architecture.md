# TravelWise 架构说明

## 范围

Phase 2 继续使用 Next.js App Router 的模块化单体。页面、服务、数据模型在一个项目中，但公开页面仍只读取公开 DTO；后台页面、Server Action 和 API Route 在服务端检查 Auth.js 管理员会话后写 PostgreSQL。没有微服务、队列或 Kubernetes。

## 模块边界

```text
app (公开页面)
  -> components (展示)
  -> intelligence/service (服务端读取)
      -> intelligence/queries (只读公开查询)
          -> db/client + db/schema (PostgreSQL)
      -> intelligence/demo (明确的开发夹具)

knowledge (公开攻略读取)
admin (管理员内容写入、审计、版本)
decision / personal (Phase 2 仍只保留职责说明)
```

公开页面不导入 `db` 或 `personal`；`/admin` 页面只通过受保护的 admin service 读取和写入。ESLint 的受限导入规则和服务端 `server-only` 边界防止个人数据进入公开页面。

Phase 3 的公开读取路径为：`app -> intelligence/knowledge service -> public query -> public DTO`。活动查询只允许 `publication_status = published`，并在服务端验证搜索参数；关键词同时匹配标题和摘要，查询使用 12 条分页限制。活动的生命周期由存储状态与当前时钟共同判断，截止时间优先于过期的编辑状态。攻略查询只允许已发布、非 DEMO 内容，并通过显式关联表展示规则、活动和证据。

## 数据模型

| 概念 | 表 | 关键设计 |
| --- | --- | --- |
| Program | `programs` | `code` 是通用会员计划标识；没有写死某个品牌 |
| Rule / RuleVersion | `rules`, `rule_versions` | 版本有生效区间、时区、条款快照；活动通过复合外键绑定对应计划 |
| Promotion | `promotions` | 活动时间窗口可为空；生命周期、核实状态、编辑状态、Demo 状态分开 |
| PromotionVersion | `promotion_versions` | 每次后台保存的不可变 JSON 快照和修订原因 |
| Guide | `guides`, `guide_categories` | 12 个 V1 研究目录、正文、标签、发布状态 |
| Evidence | `evidence` + 关联表 | 来源 URL、发布者类别、摘要、采集/核实时间；真实证据必须有 URL |
| Wallet | `wallets` | 预留 `owner_id + program_id` 租户隔离 |
| 积分批次 | `point_batches` | 来源、获得数量、剩余数量、到期时间分开，使用 bigint |
| Action | `actions` | 个人 `claim_deadline` 独立于活动结束时间；参与状态独立于活动状态 |
| AuditLog | `audit_logs` | 管理变更存操作、实体和安全字段名；不保存密码或会员账号详情 |

`Quote` 和 `ScenarioSnapshot` 在 Phase 4 作为无状态领域快照类型实现，没有为私人报价建立数据库表。快照携带计算器类型、关键输入、规则版本 ID、积分估值、结果、假设和计算时间；未来需要个人历史时再增加受权限保护的持久化表。

## 约束与真实性

- 时间使用 PostgreSQL `timestamptz`，输入必须带时区偏移或 `Z`；展示时根据记录的 IANA 时区格式化。
- 金额基础工具以 CNY 分为 bigint，避免 JavaScript 浮点误差；其他币种需要单独定义最小单位规则。
- DEMO 活动的标题必须以 `DEMO` 开头；生产环境拒绝 `TRAVELWISE_DATA_SOURCE=demo`。
- 资格与叠加关系有 `unknown` 状态，公开 DTO 保留未知，不会默认有效。
- `promotion.ends_at` 与个人 `actions.claim_deadline` 是两个字段，活动过期不能推导个人领取截止日。
- 活动必须是 `published` 才能公开查询；`draft` 和 `archived` 只可由未来的管理服务访问。

## 权限边界

Phase 2 使用 Auth.js Credentials Provider。管理员邮箱和 bcrypt 密码哈希只来自环境变量，JWT 会话默认 8 小时，登录入口由 Auth.js 处理 CSRF。`requireAdmin` 在页面和 Server Action 内执行，API 写入口还要求 same-origin 或 `Sec-Fetch-Site: same-origin`。`owners` 仍只是未来个人租户隔离预留，不能替代管理员认证。关键发布、撤回、归档、规则修订、证据写入和攻略修改写入 `audit_logs`。

## 数据源

开发默认 `demo`，用于稳定地完成公开页面冒烟测试。设置 `TRAVELWISE_DATA_SOURCE=postgres` 后，公开页面只从已迁移的 PostgreSQL 读取；数据库连接失败会报错，不会悄悄回退到 DEMO。生产配置模板默认 PostgreSQL，禁止 DEMO。后台始终使用 PostgreSQL，因为草稿、审核和审计不能保存在本地状态。

## 运行与迁移

`drizzle.config.ts` 只负责 schema、迁移目录和 SQL 生成/检查；`scripts/migrate.ts` 使用 `DATABASE_URL` 执行迁移，并将连接错误压缩为不泄漏凭据的消息。`scripts/seed.ts` 仅允许本机非生产连接，并将 DEMO 数据和 `AuditLog` 写入同一事务。

Windows 本地验收使用 PostgreSQL 17 服务 `postgresql-x64-17`，只监听 `127.0.0.1:5432`。`travelwise_dev` 和 `travelwise_test` 是独立数据库，分别由同名的非超级用户角色拥有；撤销 PUBLIC CONNECT 后，测试角色不能连接开发库。集成测试只清理已确认的测试库，开发库不会被测试清空。密码只存在被 Git 忽略的环境文件中。

## Phase 2 数据来源

首批真实内容来自可访问的官方公开页面：浦发银行《浦发银行锦江WeHotel联名信用卡权益细则》（活动期、15 间夜/10000 积分和领取窗口）以及锦江荟 App 软件许可及服务协议（实际支付金额积分公式与优惠抵扣不计积分）。系统保存 URL、来源类别、摘录、记录时间和核实状态；来源失效或条款变化时应创建新规则版本并填写修订原因。

## 公开状态与浏览边界

活动详情同时展示生命周期、可信度和资格/叠加关系。`official_verified` 只代表来源已核实，不代表活动仍在进行，也不代表用户一定符合资格。公开活动详情可以出现“官方已核实 + 已结束”。来源证据和版本历史只投影公开的标签、摘录和时间；管理员、审计操作者、修订原因和 JSON 快照不会返回。

## 后续阶段建议

Phase 5 再处理完整钱包、自动报名、爬虫和个人账户历史。Phase 4 只处理无状态计算、规则适用性和可解释结果。
# Phase 4 决策计算层

Phase 4 延续模块化单体，不把公式放入 React 页面，也不让客户端传入的规则 ID直接决定计算参数。`src/modules/decision` 只依赖 Zod 和 TypeScript 类型：

- `math.ts` 使用 bigint 表示人民币分，使用 bigint 微元表示每积分估值；格式化字符串只在 UI 边界生成。
- `rate-comparison.ts` 计算普通价与多倍积分价的现金差、积分差、增量价值和盈亏平衡点；积分未知或权益不可比时不输出无条件推荐。
- `offers.ts` 比较最终报价，并按用户给出的顺序模拟百分比、固定、满减和积分抵扣。所有选中优惠的两两关系都必须明确为已核实可叠加，未知关系只能返回阻断或假设模拟。
- `activity.ts` 计算满额、分档、固定积分和百分比现金返还，区分计划消费、额外消费、参与费用、放弃权益和奖励到账状态；`calculateTransactionPoints` 按单笔取整。
- `qualification.ts` 返回“符合已知条件 / 不符合已知条件 / 信息不足”；`rules.ts` 检查发布时间、官方核实状态、有效期、证据和手动参数冲突；`service.ts` 只从非 DEMO 数据中读取规则，并在服务端再次检查这些条件。

Quote 和 Scenario 目前是无状态领域快照类型。它们可复制、导出并携带规则版本 ID、估值假设和计算时间，但不会把私人报价自动写入数据库，也没有个人账户历史账本。现有 `rule_versions`、`promotions`、`evidence` 和版本审计表已经满足追溯要求，因此 Phase 4 不新增迁移。

UI 使用 `/calculate` 计算中心以及三个专用路径；活动详情只在奖励口径足够可靠时预填积分，其余输入由用户确认。所有结果区域同时展示现金、积分、估算价值、未知项和公式。
