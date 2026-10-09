# TravelWise Phase 1 恢复点

- 授权范围：仅 Phase 1；禁止进入 Phase 2、发布、push 或部署。
- 工作目录：`C:\Users\ct879\Desktop\travel wise`，初始化前为空，不属于其他仓库。
- 已检查：Node 24.16.0 / npm 11.13.0 / Git 2.55.0；无 Docker、psql、PostgreSQL 服务或 5432 监听。
- 当前步骤：Phase 1 代码和验证完成，等待 Owner 处理本机 PostgreSQL 阻碍。
- 验证：lint、typecheck、unit、db:check、build、4 项 E2E（桌面/移动）均通过；test:db 明确 BLOCKED。
- 已知阻碍：PostgreSQL 迁移执行和集成测试需 Owner 安装 Docker Desktop 或提供本地 PostgreSQL。
- 下一步：Owner 安装 Docker Desktop 或 PostgreSQL 后，配置 DATABASE_URL/TEST_DATABASE_URL，执行 db:migrate、db:seed、test:db 和 test:e2e:db，再重新验收 Gate。
- 中断恢复：读取 README、docs/architecture.md、本文件，检查 git status/diff/log；不要假定中断中的操作完成。
