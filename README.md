# TravelWise

TravelWise 是一个面向个人使用的旅行优惠情报与决策平台。Phase 1 建立模块化单体底座，当前只提供可核对的 DEMO 情报浏览流程；演示内容不代表真实有效的锦江荟优惠。

## 技术栈

- Next.js 16.4.0 / App Router / React 19.3.0
- TypeScript 6.0.3 strict mode
- Tailwind CSS 4.3.3，使用 shadcn/ui 的项目约定
- PostgreSQL 18 + Drizzle ORM 0.45.4 / drizzle-kit 0.31.11
- Zod 4.6.5、Vitest 5.0.3、Playwright 1.64.0

版本已写入 `package.json` 和 `package-lock.json`，安装环境要求 Node.js 24.x。

## Windows 开发启动

在 PowerShell 中：

```powershell
git clone <repository-url>
cd "travel wise"
npm ci
Copy-Item .env.example .env
notepad .env
npm run dev
```

浏览 `http://127.0.0.1:3000`。不配置数据库时，开发环境默认使用内置 DEMO 数据；页面上的 DEMO 标记和规则说明会明确提示数据边界。

## PostgreSQL 与迁移

本机需要 Docker Desktop，或安装 PostgreSQL 18 并让它监听本地 5432。项目提供了 [compose.yaml](./compose.yaml)：

```powershell
Copy-Item .env.example .env
# 在 .env 设置 POSTGRES_PASSWORD，并填写 DATABASE_URL
docker compose up -d db
npm run db:migrate
npm run db:seed
$env:TRAVELWISE_DATA_SOURCE = "postgres"
npm run dev
```

`db:generate` 只根据 schema 生成迁移，`db:check` 校验迁移历史，`db:migrate` 执行迁移。DEMO seed 仅接受本机非生产 PostgreSQL，并将开发夹具与审计记录放在同一个事务中。生产环境禁止 DEMO 数据源和 seed。

## 测试与检查

```powershell
npm run lint
npm run typecheck
npm test
npm run db:check
npm run test:e2e
npm run build
```

首次运行页面冒烟测试时先安装 Chromium：`npm run test:install`。浏览器文件放在项目的 `.cache/ms-playwright`，已被 Git 忽略。

浏览器冒烟测试使用 DEMO 数据，不依赖数据库。数据库集成测试需要独立的测试库，名称必须以 `_test` 结尾：

```powershell
docker compose --profile test up -d db-test
$env:TEST_DATABASE_URL = "postgres://travelwise:<password>@127.0.0.1:5433/travelwise_test"
npm run test:db
```

没有 Docker 或 PostgreSQL 时，静态检查、单元测试和 DEMO 浏览器测试仍可运行；迁移执行与数据库集成测试必须记录为环境阻碍，不得把跳过或失败说成通过。

## 目录与文档

`src/app` 和 `src/components` 负责公开页面；`src/db` 负责 Drizzle schema、迁移连接和开发 seed；`src/modules` 预留 intelligence、knowledge、decision、personal、admin 业务边界；`src/shared` 提供环境、金额和时区工具。`drizzle/` 保存 SQL 迁移，`tests/` 保存单元、数据库集成和页面冒烟测试。

设计细节见 [docs/architecture.md](./docs/architecture.md)，本轮验收记录见 [docs/phase-1-report.md](./docs/phase-1-report.md)。
