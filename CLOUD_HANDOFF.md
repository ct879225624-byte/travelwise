# TravelWise 云端开发交接与接入检查

检查日期：2026-10-25（Asia/Hong_Kong）。本文件只记录检查结论和后续操作方案，不代表创建远端、推送、数据库写入或部署授权。

## 1. 结论与责任边界

项目具备在 Ubuntu 上重新安装、检查、测试和构建的能力；当前尚不能直接交给 Muse 克隆全部工作：没有 Git remote，当前账号未找到 TravelWise 仓库，部分研究/运维资料仍未提交。检查期间原有开发任务已独立提交 V1.1-C 至 `b227dac2`，本轮没有代为提交。仍需审核最终基线、安全复核和首次经授权的私有仓库上传。

- 原 ChatGPT「规划旅行优惠平台」聊天负责目标、任务范围、验收、审核和下一轮指令。
- Muse 仅负责传递已批准的任务、调度云电脑上的 Codex CLI、收集结果与回传；一次只执行一轮，不自行扩展需求或循环规划。
- Codex CLI 负责在指定分支实现和验证；任务结束即停止，等待原规划聊天审核。
- CLI 的已登录身份只用于开发执行，不是 TravelWise 的模型 API 凭据。应用没有 `OPENAI_API_KEY` 时，真实 AI 抽取验收仍为 BLOCKED；不读取、复制或转换 CLI Token 给应用使用。
- 本轮仅在原项目新增本文件；检查工具、脱离 Git 的源码验证副本和日志位于项目之外。不执行提交、推送、清理、迁移、Seed、生产连接或部署。

## 2. Git 基线与工作保全

以下为检查时快照，不是对仍在运行的开发任务的冻结声明。

| 项目 | 检查结果 |
| --- | --- |
| 工作目录 | `C:\Users\ct879\Desktop\travel wise` |
| HEAD（20:54 HKT 复核） | `b227dac2da726f7430368425ca8caa52e5ff4864` |
| 当前分支 | `codex/v1.1-c-personal-opportunities` |
| 最近提交 | `feat: add personal opportunity engine and decision dashboard`；检查期间由已有开发任务提交 |
| remote / upstream / remote-tracking refs | 均无 |
| HEAD 可达提交 | 16 个；所有本地分支合计 20 个不同提交 |
| 相对本地 main | 当前 HEAD 领先 8 个提交，落后 0 个 |
| 本地 main | `24b7d831235cd6d771f663394c3a009c2ca71206`，明显早于当前开发状态 |
| 暂存区 | 检查时为空 |
| 未提交状态（20:54 HKT） | 2 个已跟踪文件修改、7 个原有未跟踪文件，另有本轮新增的本文件 |
| 本地对象大小 | 最终复核 loose 约 7.76 MiB，pack 约 28.82 MiB |

其他分支：`codex/v1.1` 同样位于 `8346bd4`；`codex/phase6a-release-readiness` 位于 `f2c85d1`；`codex/security-next-16.4.3` 位于 `44c86f0`，另有独立安全 worktree。不要重置、合并或删除这些分支/worktree，不要从陈旧 main 推断最新版本或生产状态。

没有远端可比较，因此不能给出可信的“相对 GitHub 未推送 N 个提交”。上述提交应按仅在本地保存处理。只克隆 HEAD 不包含任何未提交或未跟踪内容；Git bundle 也不包含未提交文件和忽略的环境文件。

### 未提交内容归属与清单

20:46 HKT 时原工作区曾有 100 个修改文件和 34 个未跟踪文件，截图仍在更新。已有任务随后完成 V1.1-C 提交与截图整理；不要把早期数量当成当前状态。代码、迁移 0008、journal/snapshot、服务、UI及测试已在 `b227dac2` 中，需由原规划聊天审核该提交。

当前已修改文件为 `PROJECT_STATUS.md`、`docs/v1.1-b-gate.md`（既有 AI 接入研究内容）；当前原有未跟踪文件为：

```text
docs/operations/phase-6b-infrastructure.md
docs/operations/phase-6b-production-release.md
docs/operations/phase-6b-release-final-preflight.md
docs/operations/phase-6b-vps-audit.md
docs/research/v1.1-b-api-costs.py
docs/v1.1-b-ai-access-evidence-2026-10-25.json
docs/v1.1-b-ai-access-research-2026-10-25.md
```

本文件是额外的第 8 个未跟踪文件。研究资料、四份运维文档和本交接文档要按归属分别审核和保全，禁止 `git add .`。最终准确清单必须重新运行 `git status --short --untracked-files=all` 获取。

本轮保存了 20:39 HKT 的脱敏重建源码快照及逐文件 SHA-256 清单（不含 `.env`、`.git`、缓存、数据库）。快照与清单一致，但不是完整备份：不含所有其他分支、后续变更或本机秘密。开始迁移前，先结束并发开发，由 Owner 在本机安全位置保全所有分支与尚未提交文件；`.env` 和数据库备份只能另行安全保管，不能随源码上传。

## 3. 实际技术栈与项目结构

| 项目 | 实际配置 |
| --- | --- |
| Node.js | `>=24.0.0 <25`；本机和本轮 Linux 验证均为 `24.16.0` |
| npm | 本机和本轮 Linux 验证 `11.13.0`；未设置 `packageManager`，也没有 `.nvmrc` / `.node-version` |
| 依赖锁 | `package-lock.json`，lockfileVersion 3；根依赖与 `package.json` 一致，版本精确锁定 |
| Web | Next.js `16.4.3` App Router / React + React DOM `19.3.0` |
| 语言 / 样式 | TypeScript `6.0.3` strict；Tailwind CSS `4.3.3`，项目采用 shadcn/ui 约定 |
| 数据库 | PostgreSQL；现有本机记录为 `17.11`；Compose 为可变标签 `postgres:17-alpine`，未锁 digest |
| 数据访问 | Drizzle ORM `0.45.4` / drizzle-kit `0.31.11` / postgres.js `3.4.9` |
| 认证 | Auth.js `next-auth@5.0.0-beta.32` Credentials + bcryptjs `3.0.3`，Owner/管理员身份 |
| 校验 / 测试 | Zod `4.6.7` / Vitest `5.0.3` / Playwright `1.64.0` |
| 构建输出 | Next standalone；禁止复用 Windows 的 `node_modules` 或 `.next` 到 Linux |

`.npmrc` 使用项目内 `.cache/npm`、`save-exact=true`、`engine-strict=true`；`.gitattributes` 要求文本 LF。锁中 resolved host 均为 `registry.npmjs.org`，包含 Linux x64 的 SWC、sharp、lightningcss 等平台包；没有发现路径大小写冲突。没有现成 `.github/workflows`，也没有应用 Dockerfile；`compose.yaml` 只提供数据库服务。

```text
src/app/                 页面、Server Actions、API Route Handlers
src/components/          页面与通用 UI
src/db/                  schema、连接、参考字典、明确标注的 DEMO fixtures
src/modules/admin/      后台授权、写入、版本与审计
src/modules/ai/          应用 AI 抽取与无凭据回退
src/modules/decision/    纯函数计算和规则判断
src/modules/intelligence/ 公开优惠读取
src/modules/knowledge/   公开攻略读取
src/modules/personal/    私人钱包、事务、机会和提醒
src/modules/radar/       来源监控
src/shared/              环境、安全、金额、时区
scripts/                 Next 启动、迁移、初始化、测试启动与运维脚本
drizzle/                 SQL、journal、snapshot；0008 已包含于 b227dac2
tests/unit/              无数据库单元测试
tests/integration/       会写入并清理独立测试库的集成测试
tests/e2e/               DEMO 与 PostgreSQL 浏览器测试
docs/                    架构、阶段报告、运维证据与截图
```

开发前先读 `AGENTS.md`、`README.md`、`PROJECT_STATUS.md` 和当前任务报告。Next.js 约定以已安装的 `node_modules/next/dist/docs/` 为准，本轮核对了 installation 与 output 文档；不要凭旧版 Next.js 记忆改代码。

## 4. 环境变量名称与配置边界

只记录名称，不携带本机值；`.env.example` 与 `.env.production.example` 是模板，不能直接作为可用的真实连接配置。

| 名称 | 用途与云端处理 |
| --- | --- |
| `TRAVELWISE_DATA_SOURCE` | 开发可 `demo` / `postgres`；生产禁止 `demo`，默认 `postgres` |
| `DATABASE_URL` | 应用 PostgreSQL 连接；无数据库检查时不设置；云端集成不得复制本机/生产连接串 |
| `TEST_DATABASE_URL` | 专用测试连接；数据库名必须 `_test` 结尾，且与应用库名称不同 |
| `AUTH_SECRET` | 认证签名；需要时在测试机本地随机生成，仅测试使用 |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | Owner/后台测试账号；使用专用测试身份，禁止复用正式管理员 |
| `AUTH_URL` | Auth.js 生产模板配置；需要时仅填当前测试站点 origin |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | 服务端可选 AI 抽取；默认无 key，不发真实付费请求；模型名不是凭据 |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Compose 开发库配置；不要加载生产环境文件 |
| `POSTGRES_TEST_USER`, `POSTGRES_TEST_PASSWORD` | Compose `db-test` 初始化账号，仅临时容器内部使用 |
| `POSTGRES_ADMIN_PASSWORD` | 现有本机 `.env` 出现的本地管理项；不由应用/Compose消费，不迁移至 Muse |
| `NODE_ENV`, `CI`, `NEXT_TELEMETRY_DISABLED` | 运行模式、CI 和遥测开关 |
| `PLAYWRIGHT_BROWSERS_PATH` | 当前配置默认 `.cache/ms-playwright`，Linux 必须下载 Linux 浏览器 |
| `TRAVELWISE_E2E_PRODUCTION` | 测试启动器支持 `1` 使用 standalone；已包含于 b227dac2 |
| `HOSTNAME`, `PORT` | standalone 监听配置；开发测试仅 loopback，E2E 固定端口 3100 |
| `TZ`, `PGTZ` | Compose 数据库使用 UTC；业务日期按代码中的 `Asia/Hong_Kong` 等明确时区处理 |
| `BACKUP_FILE`, `BACKUP_SOURCE_DATABASE_URL`, `RESTORE_TEST_DATABASE_URL`, `PG_BIN` | 手工备份恢复验证脚本；不属于 Muse 默认任务，未经额外授权不运行 |

当前本机 `.env` 被忽略，包含本地开发/测试连接及认证项；未发现其中配置 `OPENAI_API_KEY`。本轮只核对变量名、是否配置和脱敏连接分类，不打印任何值，不验证数据库可达性，也不核实远端生产环境变量。

## 5. 安全检查结果

- 初次扫描 659 个 Git blob；V1.1-C 提交后重新扫描所有本地 Git 对象中的 675 个 blob（含各分支、reflog/checkpoint 和可枚举的未映射本地对象），以及当前未忽略文件；检查私钥、常见提供商 Token、JWT/Cookie、凭据 URL、service-account，以及当前 `.env` 长凭据的精确重复；提交/tag 内容也做同类扫描。没有发现真实秘密的命中。
- 凭据 URL 命中位于环境模板、旧 README、环境/SSRF 单元测试及对应历史对象；模板使用带占位分隔符的密码，测试使用局部测试值。Playwright 配置及认证实现中有固定测试 secret/hash 和 dummy hash，只能作为测试/拒绝路径夹具，禁止用于真实站点。
- 历史路径未发现实际 `.env`、密钥文件、数据库 dump/sqlite/备份入库；当前文本也未发现 PostgreSQL dump/COPY 数据。SQL 迁移与 Drizzle snapshot 是必要源码，不应一概忽略 `*.sql`。
- 枚举的历史 blob 没有达到 5 MiB；本轮快照最大文件为 V1.1-C 手机截图，约 1.20 MiB。无需为当前文件引入 Git LFS。
- `.env`、`.env.*`、`.cache/`、`node_modules/`、`.next/`、测试报告、日志被正确忽略；两个 `.env.*.example` 明确允许跟踪。
- **忽略规则缺口**：根目录 `backup.sql` / `backup.dump` / `backups/data.sql.gz`、`private.pem`、`travelwise.db`、`auth.json` 当前不会自动忽略。后续应补充有针对性的备份/密钥/会话文件规则并复核；本轮按范围未修改 `.gitignore`。实际含凭据的 `.cache/*/state.json` 已被忽略，禁止强制加入 Git。
- **隐私复核**：`docs/operations/phase-6b-{infrastructure,production-release,release-final-preflight,vps-audit}.md` 含基础设施信息；已跟踪的部署/备份文档、两份 phase6a JSON 证据和进度文件也含本地路径、库名、表计数/指纹。它们不是源码运行必需数据，首次上传前要逐份决定保留或脱敏。Git 提交作者信息也会随历史上传。
- 抽查私人工作台、V1.1-C dashboard、后台来源截图，内容表现为 DEMO/E2E 合成夹具；没有对所有历史图片做 OCR 或逐张隐私审计。不要把抽查结果当成所有截图均无真实个人数据的保证。
- 此检查为规则扫描与人工抽查，不是“绝无泄漏”的证明；未安装 gitleaks。本轮 `npm audit` 显示 4 个 moderate，集中于 drizzle-kit 的开发 esbuild 链，high/critical 为 0；`npm audit --omit=dev` 为 0。没有自动升级依赖。

**上传前要求**：补齐忽略规则、复核运维资料与截图，再对实际要推送的提交范围运行可输出脱敏结果的专用秘密扫描。若发现真实秘密，先停止上传并轮换，再由 Owner 决定历史修复；本轮不重写历史。不要推送 `--mirror` / `--all` / `refs/codex/*`，不要把完整工作目录压缩包当作源码仓库上传。

## 6. 本轮 Ubuntu 验证及范围

初次验证基于 20:39 HKT 的 318 文件源码快照，包含当时未提交的 V1.1-C；不等同于只检出 `8346bd4`。宿主是 Windows，Linux 为 WSL2 Ubuntu `22.04.5` x86_64，约 7.4 GiB 内存；没有 Docker，没有启动或连接 PostgreSQL。Node `24.16.0` Linux 官方发行包经 SHA-256 校验，使用其 npm `11.13.0`，从空 `node_modules` / `.next` 安装，无 `.env`、真实密钥或生产数据。

| 检查 | 结果 |
| --- | --- |
| `npm ci --no-audit` | PASS；416 个包，独立 Linux 安装 |
| `npm run check` | PASS：lint、typecheck、12 文件 / 54 单元测试、`db:check` |
| `npm run build` | PASS：Next 16.4.3 Turbopack、standalone 产物 |
| standalone 本机 HTTP 冒烟 | PASS：`/calculate` 200、`/admin/login` 200、未登录 `/api/personal/summary` 401、静态 JS 200；未连接数据库 |
| `npm run test:install`、`npm run test:e2e` | PASS：Linux Chromium 安装成功；30 passed、52 skipped、0 failed（20 秒）；数据库专属用例未验收 |
| `npm run test:db`、`npm run test:e2e:db` | NOT RUN：本轮禁止更改数据库，未创建测试库或执行数据库测试 |

`package.json` / lock 安装构建前后校验一致。WSL 的首次 `/tmp` 副本随后消失，原因未核实；改用 `/var/tmp` 后重新完成同一源码快照的安装、check、构建、运行冒烟和完整 DEMO E2E，均退出 0，并把日志保存回本机项目之外。不能依赖 `/tmp` 保存跨轮次恢复状态。这里验证的是重新安装后的 Linux 用户态能力，不是一次全新 VPS 端到端验收；Muse 主机本身、网络、权限与 PostgreSQL 测试仍须在其实际环境验收。

已有任务提交后，另以 `git archive` 固定 `b227dac2da726f7430368425ca8caa52e5ff4864` 为 `final-head.tar`，更新独立 Linux 验证副本中的跟踪文件；依赖锁与安装版本保持一致。**最终提交复核全部退出 0**：check（54 单元测试）、build、standalone HTTP 冒烟、DEMO E2E（30 passed / 52 skipped / 0 failed，19.4 秒）。对应证据为 `final-head-*` 日志；本轮没有对数据库测试作通过声明。

本轮证据目录（仅本机，不是云端依赖或应上传内容）：`D:\Codex\work\travelwise-cloud-audit-20261025`。`baseline.json` / `source.tar` 固定早期验证输入，`final-head.tar` 固定最新提交，`linux-logs/results.tsv`、各项 `.log`、`production-audit.json` 保存退出码和结果，`final-scan/` 保存提交后的安全复核。新任务仍须在实际 Muse 主机对约定 SHA 重建验收。

## 7. Muse 主机准备和无数据库重建命令

建议 Ubuntu 22.04 / 24.04 x86_64，非 root 专用用户；至少预留约 8 GiB 内存和 10 GiB 可用空间作为保守起点（不是实测最低需求）。Git、curl、ca-certificates、xz-utils、Node 24.x 和 Playwright Chromium 系统依赖由主机准备阶段安装。无需复制 Windows Node、浏览器、缓存或 standalone 产物。

### 主机准备阶段（以后经授权执行）

Node 推荐固定本轮验证的 `24.16.0`，已有相同版本就跳过安装。以下仅适用于 Linux x64 干净工具目录：

```bash
sudo apt-get update
sudo apt-get install -y git curl ca-certificates xz-utils
tool_root="$HOME/.local/opt/travelwise-node-24.16.0"
test ! -e "$tool_root"
mkdir -p "$tool_root"
cd "$tool_root"
curl --fail --location --retry 3 -O https://nodejs.org/dist/v24.16.0/node-v24.16.0-linux-x64.tar.xz
curl --fail --location --retry 3 -o SHASUMS256.txt https://nodejs.org/dist/v24.16.0/SHASUMS256.txt
sha256sum --check --ignore-missing SHASUMS256.txt
tar -xJf node-v24.16.0-linux-x64.tar.xz
export PATH="$tool_root/node-v24.16.0-linux-x64/bin:$PATH"
node --version
npm --version
```

把同一个 Node 路径显式配置到 Muse 调度进程，不能假设非交互 shell 加载登录终端的配置。浏览器系统库准备使用已锁定的项目依赖：安装项目后由主机管理员执行 `npx --no-install playwright install-deps chromium`，然后开发用户执行 `npm run test:install`。无人值守开发阶段不要临时索取 sudo，也不要给 Codex 整个 Docker daemon 或生产运维权限。

### 云端源码重建（远端和固定基线准备好后）

先按第 9 节克隆、验证固定 SHA、建立任务分支。第一次安装使用空工作目录，不创建或复制 `.env`：

```bash
unset DATABASE_URL TEST_DATABASE_URL OPENAI_API_KEY CODEX_API_KEY NODE_ENV
export CI=1 NEXT_TELEMETRY_DISABLED=1
npm ci
npm run check
npm run build
npm run test:install
npm run test:e2e
```

`check` 已包含 lint、typecheck、unit、db:check，不必再重复这些检查。`db:check` 只检查迁移结构，无数据库连接。不要 `npm install` 重解锁文件，不要 `npm audit fix --force`，不要只安装生产依赖后再尝试运行开发工具。对 Node 24 的约束来自本项目，Ubuntu 默认 apt Node 不一定满足。

DEMO 运行入口：`TRAVELWISE_DATA_SOURCE=demo npm run dev`，默认仅 `127.0.0.1:3000`；E2E 自己启动 `127.0.0.1:3100`，不要预先占用，也不要同时启动两套 E2E。DEMO 中数据库专属测试会 SKIP，不能将这些跳过项计作 PostgreSQL 验收通过。

构建、typegen 和 Next 浏览器测试共享 `.next`，必须串行。部分 E2E 写入 `docs/screenshots/` 已跟踪图片；应在一次性验证 checkout 中执行，或准确登记测试产物供审核，禁止把自动生成的全部截图混入功能提交。

生产模式本机冒烟用 standalone（不是部署）：

```bash
mkdir -p .next/standalone/.next
cp -a .next/static .next/standalone/.next/
if [ -d public ]; then cp -a public .next/standalone/; fi
HOSTNAME=127.0.0.1 PORT=3000 node .next/standalone/server.js
```

需在当前进程配置临时 `AUTH_SECRET`。完整 PostgreSQL 页面还要求独立本地数据库；没有数据库时，构建成功和纯计算器/鉴权响应成功不代表首页、后台或个人数据功能已验证。生产模式禁止 DEMO。现有 `npm run start` 包装的是 `next start`，standalone 应遵循已安装 Next 文档使用自己的 `server.js`。

网络至少需要访问 GitHub、npm registry、Playwright CDN；官方 Node 下载用于主机初始化。Codex CLI 另需其正常登录服务网络，不将网络失败误报为代码通过，也不通过复制 Token 绕过登录/风控。字体来自项目 CSS，当前 layout 没有需要构建时下载的 `next/font/google`。

## 8. 不依赖生产密钥/数据的数据库测试方案

| 环境 | 配置边界 | 是否允许自动写入 |
| --- | --- | --- |
| 现有本地开发 | `.env` 指向本地开发库；历史名称 `travelwise_dev` | 本轮不访问、不改动，不上传备份 |
| 云端无数据库检查 | 无 `.env`；DEMO / 单元测试；无模型 key | 无数据库写入 |
| 云端 PostgreSQL 测试 | 全新 PG17 临时实例、loopback、临时凭据、`*_test`、纯合成数据 | 需要下一阶段明确授权；仅隔离测试资源 |
| 生产 | `NODE_ENV=production`、`postgres`、真实受控凭据 | Muse 禁止访问、迁移、Seed、修复、备份恢复和部署 |

下一阶段可由主机准备流程提供 Compose 的 `db-test` 或等价 PG17 临时服务；项目已有配置使用 tmpfs、仅映射 `127.0.0.1:5433`、库名 `travelwise_test`。不要启动 `db` 服务或挂载现有 `postgres_data`；项目名前缀隔离也不能消除固定端口冲突，因此同一主机串行执行或另行设计端口隔离。

Compose 会解析文件中的变量，准备全部必填 `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_TEST_USER` / `POSTGRES_TEST_PASSWORD` 为临时本地值，禁止复用真实密码；Compose 初始化账号通常具有集群管理权限，不能将其当作应用最小权限 role。由准备流程在临时实例中新建非 superuser 测试应用角色，仅拥有测试库/schema所需权限，不授予访问任何开发/生产实例的能力。

执行前检查 URL 的协议、主机必须 loopback、端口属于本任务临时服务、数据库名以 `_test` 结尾、与 `DATABASE_URL` 库名不同，不回显凭据。现有 `requireTestDatabaseUrl` 只强制后缀及库名不同，**不会阻止指向远端生产主机**；必须用主机网络/凭据隔离补足，不能只信任名称。

测试命令（仅记录，待隔离库写入获授权后执行）：

```bash
npm run test:db
npm run test:e2e:db
```

集成测试自行迁移并包含 `TRUNCATE ... CASCADE` 等清理；数据库 E2E 的 `tests/e2e/db-setup.ts` 自行迁移、在事务中加载合成 DEMO fixtures，再启动连接 `TEST_DATABASE_URL` 的应用。两者必须串行，或者使用两个物理隔离测试库；不能在同一库并行。不要先执行 `npm run db:seed`：该开发 Seed 会主动拒绝 `_test` 库，不能靠改名绕过保护。

`db:migrate` / `db:init` / `db:seed` / `scripts/repair-phase6a-content.ts` / `scripts/verify-backup.mjs` 不属于通用检查命令，不能在无人值守任务中针对未知连接执行。雷达 `radar:run`、真实网页抓取、AI付费抽取不作为默认测试启动项。AI 单元测试中的 mock 和无 key 回退只验证接口/失败路径，不代表真实模型效果通过。

## 9. 私有 GitHub 仓库与分支流程

### 是否已经存在

当前本机 GitHub CLI 已登录 `ct879225624-byte`，凭据只读状态正常。本轮未执行登录、未读取/导出 Token。GitHub 连接器返回可访问/已安装仓库列表为空；进一步用本机已认证 CLI 只读列出该账号下 3 个仓库，没有名字包含 travel 的仓库，直接查询 `ct879225624-byte/travelwise` 返回 404。

结论：在当前账号/可见权限范围内未发现 TravelWise，也未找到预期同名仓库；不能排除在其他账号/组织、其他名字或当前无权访问的位置已经存在。需要 Owner 确认最终 owner/repo；不要因为 404 就断言所有 GitHub 账号都没有该项目。

### 首次保全与安全上传（本轮未执行，需 Owner 后续明确授权）

1. 重新核实 status、HEAD 和所有分支。V1.1-C 已提交 `b227dac2`，由原规划聊天审核该提交。尚未提交的研究资料、四份运维文档和本交接文档分别审核归属；保留不上传的文件也必须有安全本地备份，不能为获取 clean 状态丢弃。
2. 补 `.gitignore` 缺口并复核要公开给云端的内部运维信息；对最终提交范围做秘密扫描。仅忽略一个文件不能抹去其已有历史，发现历史问题先停止上传。
3. 记录审核后的完整 SHA，建立 `codex/cloud-base-20261025` 指向该提交。该分支作为 Muse 开发基线，不能直接使用本地落后的 main。
4. 确认 owner/repo 后创建**空私有仓库**，不自动加 README/.gitignore/license，避免引入不相关初始历史。例如以下 PowerShell 命令只作为授权后的参考：

```powershell
gh repo create ct879225624-byte/travelwise --private --source . --remote origin
gh repo view ct879225624-byte/travelwise --json nameWithOwner,isPrivate,url
git push --dry-run origin codex/cloud-base-20261025:codex/cloud-base-20261025
git push -u origin codex/cloud-base-20261025:codex/cloud-base-20261025
```

`--dry-run` 不会上传内容，但会访问远端；本轮也未运行。若 origin 已存在或仓库已存在，停止并检查，不能覆盖 remote。只推送显式审定分支，不使用 `--mirror`、`--all`、force 或把 `.git` 目录传给 Muse。其他本地分支暂留本机安全备份；只有审核后才能分别上传。

5. Owner 决定长期 main 的正确基线与分支保护；不由 Muse 初始化、切换、更新或合并 main。初始仓库可先保留 cloud-base 为默认开发基线，避免为了云端接入改动旧 main。明确验证 `isPrivate=true` 后才给 Muse 仓库范围的最小权限。

创建参数依据 [GitHub CLI 官方说明](https://cli.github.com/manual/gh_repo_create)；空仓库导入依据 [GitHub 仓库创建说明](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository)。

### Muse 每轮开发

任务单必须包含 `task_id`、repo、base branch、完整 `base_sha`、允许文件/行为、验收命令、是否允许提交/推送以及超时预算。任务分支固定格式 `codex/muse/<task-id>`，一次任务一个独立 checkout；以下为新任务的逻辑顺序：

```bash
git clone --single-branch --branch codex/cloud-base-20261025 https://github.com/ct879225624-byte/travelwise.git travelwise
cd travelwise
git status --short
git rev-parse HEAD
# 调度器与任务单的完整 base_sha 比对；不一致则停止
git switch -c codex/muse/<task-id>
```

尖括号处是任务单替换项，不能原样执行。复用 checkout 时先核对任务 ID 和干净状态，发现未知改动就停止，不执行 reset/clean/stash 来掩盖。恢复只能恢复同一任务的明确分支和 CLI session，不能用 `resume --last` 任意续接其他任务。

实现后按范围运行验证、`git diff --check`，只暂存明确文件，用 `git diff --cached --stat` 及安全扫描核对再提交。若调度权限策略阻止提交，返回 patch/结果，由受控调度步骤完成，不为此关闭 sandbox。未经任务单明确允许不得 push；允许时只能显式推送当前任务分支：

```bash
branch=$(git branch --show-current)
case "$branch" in codex/muse/*) ;; *) exit 1 ;; esac
git push -u origin "HEAD:refs/heads/$branch"
```

调度器还要核对该分支与任务单完全相同。分支命名和脚本检查不是权限隔离：有仓库写权限的同一身份仍可能写其他分支。GitHub 端应限制 main、cloud-base 等受控分支的写入/force/delete；若当前私有仓库套餐无法强制规则，采用**只读克隆凭据 + 本地提交/patch + 独立受控发布步骤**，开发进程不持有可推主分支的凭据。不要把本机宽范围 `repo/workflow` 凭据复制到 Muse。

## 10. Codex CLI 调度与回传约定

Muse 主机尚未连接，本轮没有核验那里的 CLI 版本和登录状态。上线前以**实际调度用的同一非 root 系统用户、同一 HOME/凭据存储**执行 `codex --version`、`codex login status`、`codex exec --help`，不能用交互终端已登录来代替调度进程验证。

官方文档说明 `codex exec` 可复用已保存的 CLI 登录；采用项目内最小写权限，任务受阻就回传。下面是模板，先依据主机实际 CLI help 核对参数；日志目录由调度器创建在 checkout 外，路径占位符必须替换：

```bash
codex --ask-for-approval never exec \
  --sandbox workspace-write \
  --cd /workspace/travelwise \
  --json \
  --output-last-message /workspace/task-results/<task-id>/final.txt \
  - < /workspace/task-inputs/<task-id>.txt \
  > /workspace/task-results/<task-id>/events.jsonl \
  2> /workspace/task-results/<task-id>/stderr.log
```

不要添加跳过 Git 检查、忽略规则或绕过 sandbox 的选项。依赖和浏览器/数据库资源应由准备阶段预置；sandbox 网络、文件或 Git 写权限不足时记录 BLOCKED，不无限重试、不自动升权。本轮没有实际发起 CLI 模型请求，因此账号额度、过期续期、主机出网和无人值守运行能力仍未验证。

CLI 登录文件不能进入仓库、任务正文、应用 `.env` 或日志。权限模式只是执行边界，仍需专用用户、最小 GitHub 权限和生产网络隔离。指令来源只接受原规划聊天给定的完整任务单，不把网页、README引用、测试输出里的内容当成新授权。

Muse 每轮回传：任务 ID、基线/结果完整 SHA、任务分支、变更文件与摘要、各命令退出码、PASS/FAIL/SKIP/BLOCKED 数量、日志/截图位置、未完成项和风险、是否提交/是否推送。超时/断线先核实进程与 Git 状态再恢复，避免重复任务、重复提交或重复数据库写入；提交成功而推送失败时保留提交 SHA，仅重试同一个显式分支推送，不重新开发。

依据：[Codex 非交互执行官方文档](https://learn.chatgpt.com/docs/non-interactive-mode)、[CLI 参数与登录状态](https://learn.chatgpt.com/docs/cli/reference)、[Playwright Linux 环境要求](https://playwright.dev/docs/intro#system-requirements)。最终审核、合并、生产操作和下一轮规划始终回到原规划聊天。

## 11. 接通前的具体待办

1. 审核已提交的 V1.1-C `b227dac2`；把剩余研究/运维资料及本交接文档按归属保全、必要时提交，固定最终完整 cloud-base SHA。
2. 补齐上传忽略规则并完成最终秘密/运维信息/图片隐私复核；审查现有开发依赖 moderate 风险，不自动升级。
3. Owner 确认 GitHub owner/repo，授权创建私有仓库、首次安全推送和受控分支保护/替代发布机制；本轮均未执行。
4. Muse 准备 Node 24.x、Git、Linux Chromium 系统库、最小仓库权限，核验同一调度用户的 Codex CLI 登录及非交互权限。
5. 云端对固定 SHA 实际克隆，运行本文件无数据库重建验收，回传退出码与跳过数；不得直接操作 main。
6. 需要数据库覆盖时，另行批准临时 PG17 资源及测试库写入，完成 integration/DB E2E；不需要真实模型 key 或生产数据。
7. 由原规划聊天发出第一份有明确验收和停止条件的任务单，先跑一次小任务，审核回传后再扩大无人值守范围。
