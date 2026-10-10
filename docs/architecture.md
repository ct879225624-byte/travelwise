# TravelWise 架构说明

## 范围

Phase 1 使用 Next.js App Router 的模块化单体。页面、服务、数据模型在一个项目中，但页面不直接拼接数据库查询；公开活动由 `modules/intelligence/service.ts` 选择 DEMO 或 PostgreSQL 数据源，PostgreSQL 查询只返回公开 DTO。没有微服务、队列或 Kubernetes。

## 模块边界

```text
app (公开页面)
  -> components (展示)
  -> intelligence/service (服务端读取)
      -> intelligence/queries (只读公开查询)
          -> db/client + db/schema (PostgreSQL)
      -> intelligence/demo (明确的开发夹具)

knowledge / decision / personal / admin (独立业务边界)
  -> Phase 1 只保留职责说明与持久化结构，未提供写入 API
```

页面层不导入 `db`、`personal` 或 `admin`。ESLint 的受限导入规则和服务端 `server-only` 边界共同防止把个人数据或管理数据带进公开页面。

## 数据模型

| 概念 | Phase 1 表 | 关键设计 |
| --- | --- | --- |
| Program | `programs` | `code` 是通用会员计划标识；没有写死某个品牌 |
| Rule / RuleVersion | `rules`, `rule_versions` | 版本有生效区间、时区、条款快照；活动通过复合外键绑定对应计划 |
| Promotion | `promotions` | `starts_at/ends_at` 是活动期限；发布状态、暂停状态、Demo 状态分开 |
| Evidence | `evidence` | 来源 URL、摘录、采集/验证时间；真实证据必须有 URL |
| Wallet | `wallets` | 预留 `owner_id + program_id` 租户隔离 |
| 积分批次 | `point_batches` | 来源、获得数量、剩余数量、到期时间分开，使用 bigint |
| Action | `actions` | 个人 `claim_deadline` 独立于活动结束时间；参与状态独立于活动状态 |
| AuditLog | `audit_logs` | 管理变更存操作、实体和安全字段名；不保存密码或会员账号详情 |

`Scenario` 和 `Quote` 属于后续决策/报价模块，本轮没有为未授权功能添加表。未来 Scenario 必须绑定 `rule_version_id`，结果要分别记录现金支出、积分消耗、预期返分、机会成本和已兑现收益。

## 约束与真实性

- 时间使用 PostgreSQL `timestamptz`，输入必须带时区偏移或 `Z`；展示时根据记录的 IANA 时区格式化。
- 金额基础工具以 CNY 分为 bigint，避免 JavaScript 浮点误差；其他币种需要单独定义最小单位规则。
- DEMO 活动的标题必须以 `DEMO` 开头；生产环境拒绝 `TRAVELWISE_DATA_SOURCE=demo`。
- 资格与叠加关系有 `unknown` 状态，公开 DTO 保留未知，不会默认有效。
- `promotion.ends_at` 与个人 `actions.claim_deadline` 是两个字段，活动过期不能推导个人领取截止日。
- 活动必须是 `published` 才能公开查询；`draft` 和 `archived` 只可由未来的管理服务访问。

## 权限边界

Phase 1 没有认证系统，也没有管理 API、Server Action 或个人写入接口。`owners` 和复合外键只为未来租户隔离准备，不能替代认证。完成可靠身份认证、服务端角色授权、输入校验和审计后，才可以增加 Admin/Personal 写操作。

## 数据源

开发默认 `demo`，用于稳定地完成页面和浏览器冒烟测试。设置 `TRAVELWISE_DATA_SOURCE=postgres` 后，服务只从已迁移的 PostgreSQL 读取；数据库连接失败会报错，不会悄悄回退到 DEMO。生产配置模板默认 PostgreSQL，禁止 DEMO。

## 运行与迁移

`drizzle.config.ts` 只负责 schema、迁移目录和 SQL 生成/检查；`scripts/migrate.ts` 使用 `DATABASE_URL` 执行迁移，并将连接错误压缩为不泄漏凭据的消息。`scripts/seed.ts` 仅允许本机非生产连接，并将 DEMO 数据和 `AuditLog` 写入同一事务。

Windows 本地验收使用 PostgreSQL 17 服务 `postgresql-x64-17`，只监听 `127.0.0.1:5432`。`travelwise_dev` 和 `travelwise_test` 是独立数据库，分别由同名的非超级用户角色拥有；撤销 PUBLIC CONNECT 后，测试角色不能连接开发库。集成测试只清理已确认的测试库，开发库不会被测试清空。密码只存在被 Git 忽略的环境文件中。

## 后续阶段建议

Phase 2 需要 Owner 单独授权后，从一项决策计算器开始：先建 Scenario/Quote 的输入和输出契约，再实现纯函数计算与单元测试。随后再做知识库规则版本浏览，最后在认证完成后开放 Personal 和 Admin 服务。任何真实优惠接入前都要补充来源、校验和修订流程。
