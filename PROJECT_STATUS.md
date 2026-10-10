# TravelWise Phase 1B 恢复点

- 授权范围：仅 Phase 1B；禁止进入 Phase 2、发布、push 或部署。
- 工作目录：`C:\\Users\\ct879\\Desktop\\travel wise`；`.env` 和安装缓存均被 Git 忽略。
- 环境：Windows 11 x64、Node 24.16.0、npm 11.13.0、Git 2.55.0、PostgreSQL 17.11；服务 `postgresql-x64-17` 为 Running/Auto，监听 `127.0.0.1:5432`。
- 数据库：`travelwise_dev` / `travelwise_test` 已建立；应用连接角色分别为非超级用户 `travelwise_dev` / `travelwise_test`，跨库访问被拒绝。
- 已验证：迁移、seed 两次幂等、真实 PostgreSQL 集成测试（6 项）、check、DEMO E2E（4 项）、PostgreSQL E2E（4 项）、build 全部通过。
- 清理：测试数据库集成测试结束后清理自身表；开发库保留 1 条明确 DEMO 活动、证据和审计记录。
- Gate：`TRAVELWISE_PHASE_1_GATE=PASS`。
