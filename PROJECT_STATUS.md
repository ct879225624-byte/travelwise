# TravelWise 公开试用沙盒 + 作品集（2026-12-04，Asia/Hong_Kong）

- 分支 `claude/guest-sandbox-73e857`（worktree），计划 `docs/superpowers/plans/2026-12-04-public-sandbox-portfolio.md`，设计 `docs/superpowers/specs/2026-12-04-public-sandbox-portfolio-design.md`。
- 交付：无需注册的 24 小时访客沙盒（签名 Cookie + 数据库双重校验、写操作白名单、示例数据、每 IP 每小时 5 次与 300 个活跃访客上限、重新开始）；访客配额；过期访客清理脚本 `npm run guest:cleanup`（只删 `kind='guest'` 且已过期，单事务分批）；匿名使用漏斗 `/api/events` + `/admin/analytics`；作品集首页、试用条、案例页 `/case`。
- 迁移 `0013_bumpy_doctor_faustus.sql`：`owners.kind`/`expires_at` + CHECK `owner_guest_expiry`，新表 `analytics_events`。
- 验证（隔离测试库 `travelwise_test`）：check（lint/typecheck/102 unit/迁移检查）、build、79 PG integration、DEMO E2E 36 PASS（68 DB 专属 SKIP）、完整 DB E2E 99 PASS（5 个既有重复截图 SKIP，无新增 SKIP）。 GitHub Actions 手动运行 47377654340（`be005dd`，2026-12-05）全部通过，计数与本地一致。
- 既有 E2E 调整：匿名访问 `/me`、`/me/records` 现在跳 `/#try`（原为管理员登录页），导航“我的”改为“试用”；相应断言已更新，401 校验不变。
- `/case` 文案 Owner 已审定（2026-12-05，未加个人动机句）。部署阻塞项：① 只读核查生产 nginx `limit_req`/`limit_conn` 阈值，确认 nginx 覆盖 `X-Forwarded-For`、是否经 Cloudflare 代理（限流按首个 XFF 值；XFF 缺失时全站共用 `unknown` 一个桶，试用会不可用）；② 发布包不含 `src`/`scripts`/`tsx`，`guest:cleanup` 需仿雷达 runner 从发布 SHA 打成单文件 bundle 放入 `/srv/travelwise/jobs/` 并配 timer，否则过期访客和 180 天前事件不会被删。
- `PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`。未 push、未部署，未访问 VPS / nginx / Blue Room / 生产库。

# TravelWise V1.1-C 完成（2026-10-25，Asia/Hong_Kong）

- 分支 `codex/v1.1-c-personal-opportunities`，起点 `8346bd4`，Next.js 保持 16.4.3 安全基线。
- 交付个人机会匹配、四态资格与透明排序、三类计算器复算、持久站内提醒、新 `/me` 及保留的 `/me/records`；迁移 `0008_youthful_forge.sql` 只新增两张私人表。
- 验证通过：lint/typecheck/54 unit/40 PG integration/build/schema；完整生产构建数据库 E2E 77 PASS（5 原有重复截图 SKIP）；DEMO 30 PASS（52 DB 专属 SKIP）；干净 C 桌面/手机 6 PASS，独立空状态 2 PASS。
- 架构与验收：`docs/v1.1-c-architecture.md`、`docs/v1.1-c-gate.md`；截图在 `docs/screenshots/v1.1-c/`。
- `TRAVELWISE_V1_1_C_GATE=PASS`，`V1_1_B_REAL_AI=BLOCKED`，`PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`。未 push、部署或访问生产/Blue Room；测试仅使用新建本地隔离库，临时实例已停止。
- 原有未提交研究/运维文档完整保留，不混入本任务提交。后续需要管理员按真实官方内容完善结构化规则及个人记录；无需等待 AI Key 使用 C。

# TravelWise V1.1-B AI 接入研究（2026-10-25）

- 生产 V1 安全热修复已在前一任务正式完成：实际发布源`5fd7f31c`，Next16.4.3，独立报告位于安全worktree `docs/operations/security-hotfix-deployment-2026-10-25.md`。下方历史`NOT_AUTHORIZED`条目不代表当前生产状态；本轮未连接或改动生产。
- Owner本轮确认TravelWise尚未申请/获批SIWC私有客户端。已核对官方文档、条款及自托管VM指南，不把Owner-only/订阅/开源库等同应用准入，不启动OAuth，不读取Codex缓存或Token。
- pi旧仓库已迁移到`earendil-works/pi`；旧`@mariozechner/pi-ai@0.73.1`已deprecated，新包1.4.0。区分legacy Codex backend-api与新版官方SIWC Provider，两者不能混用。
- 推荐下一轮保留现有OpenAI Responses Adapter，以正规API在独立本地PoC验证。Luna官方Standard费率$0.10/$0.50每百万输入/输出tokens，假设1000次80%文本/20%图片约$0.84；仅预算估算，非真实调用账单。
- 本轮无模型调用、无真实文本/图片质量验收，OpenAI/Gemini/Anthropic API Key均未配置；V1.1-B维持BLOCKED。业务代码、依赖与数据库不变，未部署或push。
- 研究报告：`docs/v1.1-b-ai-access-research-2026-10-25.md`；可复算费用：`docs/research/v1.1-b-api-costs.py`。等待Owner批准正规API预算与配置Key，或取得SIWC私有客户端准入后，再启动授权PoC；本轮研究完成停止。

# TravelWise V1 紧急安全补丁同步（2026-10-25）

- 独立安全 worktree / 分支 `codex/security-next-16.4.3` 从生产 `f2c85d1` 建立；依赖提交 `8c15ae20af85e10270341625b7e69b49a3d84628`，Linux 发布源 `5fd7f31c37ede0f0a9f077a2837a29bc2350f155`。V1.1 功能未进入生产补丁。
- 安全验收 PASS：lint/typecheck、38 unit、25 PG17 integration、67 完整生产模式 DB E2E（5 既有重复截图 SKIP）、Windows/Linux build、最终 Linux x64 包解包后 16 smoke 及四种图片编解码/优化。报告位于安全 worktree 的 `docs/operations/security-patch-2026-10-25.md`。
- 本分支只 cherry-pick 依赖补丁，提交 `47f1f2cf8d001bff89c68521d451bf9734caf599`：Next/eslint-config-next 16.4.3、Zod 4.6.7；React/React DOM 19.3.0、sharp 0.35.5 不变。没有合并安全分支的测试辅助代码或改动 V1.1 业务代码。
- 同步后本分支 check（lint/typecheck/45 unit/迁移检查）、27 PG17 integration、build、6 个生产模式 V1.1 管理入口桌面/移动 E2E 全通过。测试只使用本次新建的隔离数据库。生产依赖 audit 0；DrizzleKit 的开发 esbuild 链 4 moderate 保留，未强制批量升级。
- `TRAVELWISE_V1_1_A_GATE=PASS`；`TRAVELWISE_V1_1_B_GATE=BLOCKED`，真实模型凭据问题未变化，没有以 Mock 结果通关。
- `SECURITY_PATCH_GATE=PASS`；`PRODUCTION_PATCH_READY=YES`；`PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`。未 push、未部署、未修改 VPS / Blue Room / nginx / SSH / 正式数据库或数据；四份原有未跟踪运维文档保留。

# TravelWise V1.1 开发状态（2026-10-24，分支 `codex/v1.1`）

- 从实际 HEAD `f2c85d1` 建立开发分支；未 push、未部署、未修改生产数据库，保留原有 Phase 6B 未跟踪运维文档。
- V1.1-A 已实现并验证：雷达来源、版本/指纹、Diff、运行日志、SSRF 校验、管理员收件箱、低频 runner、迁移 `0007_icy_clea.sql`。Gate：`TRAVELWISE_V1_1_A_GATE=PASS`。
- V1.1-B 已实现可审核接口和人工回退；真实 OpenAI 文本/图片调用未执行，因为 `.env` 没有 `OPENAI_API_KEY`。Gate：`TRAVELWISE_V1_1_B_GATE=BLOCKED`，不是 Mock 通过。
- 当前验证：lint/typecheck/unit/PG integration/DEMO E2E/DB E2E/build 全部通过；新增桌面/移动管理员截图在 `docs/screenshots/v1.1/`。下一步只在补齐服务端模型凭据后执行真实 AI 验收，不进入 V1.1-C。

# TravelWise Phase 6B-0 预检完成（2026-10-20，等待 Owner 只读 SSH 授权）

- 冻结 HEAD：`15f29c2dcfccad6a69735074ee84676b1f55cfd0`，工作区在预检前 clean；本轮只新增预检文档，未改代码、未 push、未部署。
- 目标东京 VPS 未提供只读 SSH 条件，未尝试连接；VPS 容量和 Blue Room 隔离均为 `UNVERIFIED`。预检 Gate 为 `BLOCKED`，不是软件测试失败。
- 本地结论：`PRIVATE_BETA_READINESS=YES`（Owner-only、人工维护、无 DEMO）；`PUBLIC_LAUNCH_READINESS=NO`（内容有限且主机/TLS/备份未实测）；`PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`。
- 详细方案：`docs/operations/phase-6b-preflight.md`。取得只读 SSH 授权后，先完成资源、端口、服务、备份和 Blue Room 摘要，再等待单独部署授权。

# TravelWise Phase 6A 完成（验收 2026-10-20，待 Owner Release Review）

- 分支：`codex/phase6a-release-readiness`；本地审计、隔离恢复、必要修复、文档与 Git 提交已完成；未部署、未 push、未访问其他项目。
- Gate：`TRAVELWISE_PHASE_6A_GATE=PASS`，`SOFTWARE_READINESS=PASS`，`CONTENT_READINESS=LIMITED`，`SECURITY_GATE=PASS`，`BACKUP_RESTORE_GATE=PASS`，`READY_FOR_OWNER_RELEASE_REVIEW=YES`，`PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`。
- 回归：check 38 unit PASS；PostgreSQL 集成 25/25；DEMO E2E 28 PASS/42 数据库专属 SKIP；数据库 E2E 65 PASS/5 重复截图 SKIP；FLOW-A 4/4；Next production build PASS。
- 数据：开发库先完成本地备份，再执行0006和内容修订；私人表及私人审计摘要不变，修订二跑 no-op。正式内容仍限一条活动和一篇攻略，动态会员/积分/叠加规则须 Owner 维护。
- 恢复：PostgreSQL 17.11 新隔离 cluster 备份到新库，24张表摘要和积分账一致；standalone 恢复库应用读取、退出401、短暂数据库中断后的重连均通过。证据在 `docs/operations/phase6a-restore-evidence.json`。
- 风险：生产 VPS、HTTPS、代理、容量、异地备份和定时任务未实测；P2/P3 已登记。继续工作前先读取本报告和 Git 状态。

# TravelWise Phase 2 完成点

## Phase 6A 中途记录（已封存，2026-10-20，Asia/Hong_Kong）

- 授权：仅本项目本地审计、隔离测试、确定缺陷修复、文档与本地提交；禁止部署、push、其他项目与 Phase 6B。
- 已核基线：HEAD `24b7d83`，实现 `900333c`；开始时 Git clean，现有脚本/Phase 5 报告一致。
- 隔离：新建 PostgreSQL 17.11 临时 cluster，127.0.0.1:5546；integration/browser/seed/restore 四库与现有 5432 实例分开；app role 非 superuser。凭据只在忽略的 `.cache/phase6a/state.json`，不输出或提交。
- 已验证：全新隔离库原 21 项 PG 集成通过；全新迁移成功。现有开发库只读发现旧 E2E 正式发布夹具污染，禁止据此直接发布，审计矩阵将列出清理前提；未改开发库。
- 当时进行中：安全边界、真实来源、后台维护、全站浏览器、备份恢复与部署/回滚文档；以下条目保留为中断恢复历史。
- 恢复：先核 Git diff、此文件和 Phase 6A 报告；临时进程/运行中的测试视为未知，检查端口与日志后继续。Next build/check/E2E 共享产物需顺序执行。
- 中途恢复点：分支 `codex/phase6a-release-readiness`；check含38unit PASS、PG24 PASS、DEMO28 PASS/42DB专属SKIP；首次全DB64 PASS/5重复截图SKIP/1FLOW-A发布等待失败，UI代理正定位，尚不宣布Gate。
- 已新增0006（仅取消来源URL唯一，schema/journal/snapshot同步）；已在备份开发库后执行0006。备份及私表摘要位置仅在忽略的 `.cache/phase6a/development-before.json`，含私人数据的dump不入Git。开发内容修正脚本仍待隔离演练/审查后执行，再核私人摘要。
- 中途下一步已完成：修复并重跑DB E2E、整库备份恢复与恢复库应用读取、生产模式本地构建/启动、正式内容事务修订、最终check和Git提交。

- 授权范围：Phase 2；未发布、未 push、未部署，Phase 3 未开始。
- 工作目录：`C:\\Users\\ct879\\Desktop\\travel wise`；`.env` 和安装缓存均被 Git 忽略。
- 环境：Windows 11 x64、Node 24.16.0、npm 11.13.0、Git 2.55.0、PostgreSQL 17.11；服务 `postgresql-x64-17` 为 Running/Auto，监听 `127.0.0.1:5432`。
- 数据库：`travelwise_dev` / `travelwise_test` 已建立；应用连接角色分别为非超级用户 `travelwise_dev` / `travelwise_test`，跨库访问被拒绝。
- 已验证：Phase 2 增量迁移、seed 两次幂等、真实 PostgreSQL 集成测试（6 项）、check、DEMO E2E（6 项通过/2 项无数据库跳过）、PostgreSQL E2E（8 项）、build 全部通过。
- 内容：开发库包含 12 个攻略分类、1 条官方核实真实活动、1 篇官方协议摘要攻略、1 条 DEMO 活动和来源审计记录；E2E 新增记录仅用于验收。
- Gate：`TRAVELWISE_PHASE_1_GATE=PASS`，`TRAVELWISE_PHASE_2_GATE=PASS`。

## TravelWise Phase 4 完成

- 已交付：三类无状态计算器、规则适用性与资格解释、优惠叠加校验、活动详情跳转、桌面/移动截图和验收报告。
- 已确认：复用现有 Rule/RuleVersion/Promotion/Evidence；不新增用户报价持久化表，Quote/Scenario 使用可序列化领域快照。
- Gate：`TRAVELWISE_PHASE_4_GATE=PASS`。未进入 Phase 5。

## Phase 5 完成（验收 2026-10-19，交付 2026-10-20）

- 基线：`e0165d9`。交付会员权益、积分批次/流水、按周期活动计划、确认后生成待办、三计算器私人快照与收益双视图。
- 正式迁移 0002–0005；复用原认证和 Wallet/PointBatch/Action/AuditLog，未新增依赖。Owner 行锁、事务、幂等摘要和复合外键保证余额及奖励一致性。
- 验证：check（17 单元）PASS；PostgreSQL 21/21 PASS；数据库 E2E 50/50 PASS，另 2 项活动关联规则证据定向 PASS；DEMO E2E 26 PASS/24 数据库专属 SKIP；build PASS。
- 迁移两次、Seed 两次与私人行摘要核对 PASS；从带余额/重复活动的 Phase 1 数据完整升级 PASS。
- 迁移前 SQL 与迁移后整库 archive 在 `D:/Codex/work`，未入 Git；archive 表数据清单已核验，未执行覆盖性恢复。
- 截图与最终口径见 `docs/phase-5-report.md`，包含 375/390px。数据和资格仍需人工核实；站内提示不会在关站时推送。
- Gate：`TRAVELWISE_PHASE_5_GATE=PASS`。仅本地提交；没有 push、部署或 Phase 6 工作。
- 实现提交：`900333c008e8448aea9e01b1069fb73c714c0715`；提交后工作区干净。验收封存提交仅补本文和 Phase 5 报告的提交记录。
