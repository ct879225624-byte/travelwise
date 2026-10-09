# TravelWise Phase 1 验收记录

日期：2026-10-09（Asia/Hong_Kong）

## 已完成

- 初始化 Git 仓库、Next.js App Router、TypeScript strict、ESLint、Tailwind CSS、Vitest、Playwright。
- 建立 `intelligence / knowledge / decision / personal / admin` 模块目录与职责边界。
- 建立 PostgreSQL/Drizzle schema 与初始迁移，覆盖 Program、Rule/RuleVersion、Promotion、Evidence、Wallet、积分批次、Action、AuditLog。
- 建立公开首页、发现、攻略、计算、我的和活动详情路由；页面使用明确的 DEMO 夹具。
- 活动详情展示有效期、规则版本、未知资格/叠加关系及证据摘录。
- 建立金额、时间、环境变量和公开 DTO 校验的 6 个单元测试。
- 建立独立 `_test` 数据库约束的集成测试与 DEMO 浏览器冒烟测试配置。
- 编写 README、架构说明、环境样例和 compose 配置。

## 实际验证

| 命令 | 结果 |
| --- | --- |
| `npm install` | 通过，依赖锁文件已生成 |
| `npm run db:generate` | 通过，生成 `drizzle/0000_icy_jane_foster.sql` |
| `npm run db:check` | 通过 |
| `npm run lint` | 通过 |
| `npm run typecheck` | 通过；Next route types 生成成功 |
| `npm test` | 通过：3 个文件、6 个测试 |
| `npm run check` | 通过：lint、typecheck、unit、db:check 串联通过 |
| `npm run test:e2e` | 通过：桌面/移动共 4 个测试 |
| `npm run build` | 通过：Next 生产构建成功 |
| `npm run db:migrate` | 阻塞：本机未安装 Docker/PostgreSQL，且未配置 DATABASE_URL |
| `npm run test:db` | 阻塞并以失败退出：测试明确报 `BLOCKED: TEST_DATABASE_URL is required` |

## 已知限制

本机检查到 Node.js 24.16.0、npm 11.13.0 和 Git 2.55.0；没有 Docker、psql、PostgreSQL 服务或 5432 监听。因此无法诚实宣称迁移已连接数据库执行，也无法运行数据库集成测试。安装 Docker Desktop 或 PostgreSQL 后，按 README 启动 `db`/`db-test`，再运行迁移、seed 和集成测试即可复核。

页面默认使用 DEMO 数据，演示内容是虚构夹具；没有接入锦江荟账户、真实活动、AI、爬虫、预订、报名、积分领取或生产部署。

## 后续建议

下一阶段必须获得 Owner 授权后再开始。建议先实现一个独立的 Scenario/Quote 计算器和规则版本绑定，再扩展知识库。认证和服务端授权完成前，不开放任何个人或管理写接口。

## Gate

`TRAVELWISE_PHASE_1_GATE=BLOCKED`

原因：项目代码、页面、静态检查和迁移文件已建立，但验收要求“PostgreSQL 数据库迁移能够执行”和数据库集成测试仍受本机缺少 PostgreSQL/Docker 阻碍。安装并启动数据库后需重新执行上述两项，再由 Owner 验收。
