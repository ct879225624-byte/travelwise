# TravelWise V1 正式安全热修复（2026-10-25，已发布）

- 本轮已获明确生产热修复授权；仅切换 V1 Linux standalone 至 Next 16.4.3，不运行迁移，不修改业务代码、Blue Room、nginx、SSH、防火墙或备份配置。
- 已核实安全 HEAD `a0192bed` 比构建源 `5fd7f31c` 只新增验收文档；`src/`、schema、0000–0006 与生产基线一致；包 SHA-256 与授权值一致。
- 本轮逐文件核验源码271项及包内1691项全部一致。R2最近备份四类对象下载比对通过，本地PG17.11恢复24表与生产一致；未写生产库或R2对象。
- 最终于15:04:09–15:04:12 HKT切换，15:04:46完成验收。current和实际PID588594均运行`5fd7f31c`、Next16.4.3；正式表内容/schema/序列及受保护配置不变。
- 首次新版业务冒烟通过后，独立日志验收脚本时间格式不兼容触发自动回滚成功；修正运维检查后再次切换并全部通过。完整记录见独立报告，未修改线上业务代码。
- 真实HTTPS、Owner登录/退出、Secure Cookie、权限/私人隔离、三计算器、个人空状态、390px及日志通过；TravelWise/PG/Blue Room健康，PG和Blue Room PID未变；备份timer active、最近结果success。
- 永久回滚入口：`bash /srv/travelwise/hotfix-20261025/rollback.sh`，旧`f2c85d1` release保留；不需要数据库恢复。旧16.4.0仅供紧急临时回退。
- 独立报告：`docs/operations/security-hotfix-deployment-2026-10-25.md`；证据：同目录`security-hotfix-deployment-evidence-2026-10-25.json`；原始脱敏记录：`.cache/security-hotfix/`。六项最终Gate全部通过，补丁正式生效，任务停止，不进入V1.1或下一阶段。

# TravelWise V1 紧急安全补丁（2026-10-25，验收完成）

- 隔离 worktree：`D:/Codex/work/travelwise-security-next-16.4.3`；分支 `codex/security-next-16.4.3`，从正式应用基线 `f2c85d1` 建立。
- 线上仅只读核实当前 release 与版本：Next.js 16.4.0、React/React DOM 19.3.0、sharp 0.35.5。未改 VPS、SSH 配置、nginx、Blue Room、R2、正式数据库或数据；未 push、未部署。
- 最小依赖补丁：Next/eslint-config-next 16.4.3、Zod 4.6.7；React/sharp 保留兼容且已核实的版本。仅必要依赖及验收脚本，无业务重构或迁移。
- 最终通过：lint/typecheck/38 单元/25 项 PostgreSQL 17 集成；Windows 及 Ubuntu 22.04 x64、Node 24.21.0 原生 build；完整生产模式数据库 E2E 67 PASS / 5 既有重复截图 SKIP；最终 Linux 包解包后 16/16 桌面/移动 smoke 及 PNG/JPEG/WebP/AVIF/SVG 策略。
- 依赖补丁 `8c15ae20af85e10270341625b7e69b49a3d84628`；发布源提交 `5fd7f31c37ede0f0a9f077a2837a29bc2350f155`。包位于 `D:/Codex/outputs/travelwise-linux-x64-security-5fd7f31c37ede0f0a9f077a2837a29bc2350f155.tar.gz`；SHA-256 `e16a8f3f61541f0bf7d9aa18b04a934c7a2ec5c79447f16a87cd72e8860f7df6`。
- 开发模式两轮偶发交互失败已如实记入报告；不改业务断言、不加 retry，以完整生产模式矩阵核验实际发布行为。R2 只读复核、不执行新增对象往返；开发工具链 4 moderate 不进入 standalone。
- 日志与测试库状态保存在被忽略的 `.cache/security/`；Linux 构建/验收副本在 WSL `/home/ct879/codex-security-next-16.4.3/`。不删除恢复证据，不重新初始化测试库。
- 依赖提交已同步到 V1.1（`47f1f2c`），45 单元 / 27 PG17 集成 / check / build / 6 生产模式管理入口 E2E 通过。V1.1-A 维持 PASS，V1.1-B 维持 BLOCKED；没有真实 AI 请求或 Mock 通关。
- 完整报告：`docs/operations/security-patch-2026-10-25.md`；证据摘要：`docs/operations/security-patch-evidence.json`。`SECURITY_PATCH_GATE=PASS`，`PRODUCTION_PATCH_READY=YES`，`V1_REGRESSION=PASS`，`PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`。交付后停止，不 push / 部署 / AI 接入 / V1.1-C。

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
