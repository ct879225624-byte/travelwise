# PostgreSQL 备份与恢复

日期：2026-10-20（Asia/Hong_Kong）。只在本机独立验收实例进行演练，不覆盖开发库、原测试库或生产库。实际结果以同目录 `phase6a-restore-evidence.json` 及主验收报告为准；只有 archive 清单不是恢复成功。

## 范围与工具

本地使用 PostgreSQL 17.11 官方 Windows `pg_dump`/`pg_restore`，来源验收库 `travelwise_phase6a_browser_test`，空目标 `travelwise_phase6a_restore_test`；两者在新 cluster 的 127.0.0.1:5546，与现有5432实例分离。应用角色不是超级用户，不能建库/建角色。

备份必须包括 public 全表、Drizzle迁移历史、规则/活动/攻略版本、证据、Owner映射、积分批次及流水、参与/待办、方案快照、收益、审计记录。不能只备份余额。Auth Secret、管理员密码哈希、PG角色/权限、代理/环境配置不由单库 archive 完整覆盖，另行加密保管及记录恢复步骤。

`pg_dump -Fc` 是单库一致性快照，可在并发使用时备份；升级演练/逐表前后摘要比较要求暂停写入。依据 [PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) 和 [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)；工具主版本应与源PG兼容，不能用较旧工具读取较新服务端。

## 经授权后在 Linux 生产执行的流程

此段仅为计划，不表示本阶段已在Linux执行。先核实目标实例/库/角色，备份目录0700。使用0600 `PGPASSFILE` 或受保护的 PG service配置供凭据，不在命令行放密码/完整连接URL，不打印环境变量。

```bash
umask 077
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=travelwise_prod
export PGPASSFILE=/etc/travelwise/pgpass
tw_backup="/var/backups/travelwise/travelwise-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-acl --file "$tw_backup" --dbname=travelwise_prod
pg_restore --list "$tw_backup" > "$tw_backup.list"
sha256sum "$tw_backup" > "$tw_backup.sha256"
```

检查每个命令exit code、stderr警告、archive大小与预期表；失败不能上传一个空文件后报成功。配置备份完成/失败和距最近成功时长告警。本地保留至少7份，另有独立加密副本；不自动删除旧备份，清理策略由Owner批准。需要记录代码SHA、PG版本、时间、迁移最后编号及文件校验和。

由管理员在**新建**的恢复库给应用角色所有权，不能覆盖原库；库已存在时停止核查，不使用 `--clean` 或 DROP：

```bash
# 管理员在受控维护会话中，核对实例后创建空库
createdb --owner=travelwise_prod travelwise_restore_test
# 随后切回应用角色的受保护连接配置
pg_restore --no-owner --no-acl --exit-on-error --single-transaction \
  --dbname=travelwise_restore_test "$tw_backup"
```

`--no-owner --no-acl` 让新库角色持有恢复对象；原始grant需按最小权限方案重新核实。archive来自不可信源时禁止直接执行恢复，因为恢复包含DDL/可执行数据库对象。

## 本次可重复验收命令

仓库 `scripts/verify-backup.mjs` 只接受本机 `*_test` 来源与本机 `*_restore_test` 空目标，生产 NODE_ENV直接拒绝。新绝对 archive 路径不得已存在；脚本不 DROP、不 TRUNCATE、不覆盖已有文件，目标已有用户表就停止。凭据仅通过调用环境传给PG工具，异常不打印连接URL/命令stderr。

在本次运行上下文，由忽略的 `.cache/phase6a/state.json` 安全注入以下变量，未提交连接串：

```text
BACKUP_SOURCE_DATABASE_URL = 独立验收来源库连接（不得是真实个人库）
RESTORE_TEST_DATABASE_URL = 新建空恢复验收库连接
PG_BIN = C:/Program Files/PostgreSQL/17/bin
BACKUP_FILE = D:/Codex/work/travelwise-phase6a-20261020-v2/phase6a-acceptance.dump
node scripts/verify-backup.mjs
```

脚本实际调用：

```text
pg_dump --format=custom --no-acl --file <新的archive路径>
pg_restore --no-owner --no-acl --exit-on-error --single-transaction --dbname travelwise_phase6a_restore_test <archive>
```

连接参数通过 `PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE` 子进程环境注入，不出现在参数/日志；生产持久化使用pgpass，不沿用验收state。

## 恢复验收标准

1. 恢复前后 public/Drizzle 的每张表计数相同，并对全行 JSON 排序摘要完全相同；比较窗口禁止写入。摘要用于完整性而非匿名化：不要公开原始私人数据。
2. 存在代表性积分批次/流水、参与、待办、收益和私人计算；规则至少有两个版本，旧证据、旧规则与方案原始输入都保留。
3. 每钱包批次 remaining_points 合计等于 signed 流水合计；非负检查和 Owner/Program/Wallet 外键有效；constraint均validated。历史FK/快照依赖全表摘要共同核对。
4. 将**隔离应用**连接切到恢复库，用同一测试认证登录，通过应用读取公开活动、个人概览、积分流水/余额、收益、历史方案及旧规则依据；不把直接SQL可读冒充应用可读。
5. 浏览器记录 `applicationReadVerified`；在此前证据JSON必须保持 false。同时保留备份SHA256、PG版本、恢复耗时及逐表结果。

## 故障处置及边界

连接失败/磁盘不足/校验不一致时停止恢复，保留原库和archive，只报告失败。不在真实个人数据库做故障注入。Owner会话故障不能靠删除Owner或重建钱包解决；核对认证映射及独立环境配置。

本次 Windows 小夹具、同机新库恢复只能验证软件恢复链路；没有验证真实VPS磁盘故障、异地下载、加密密钥可用性、生产容量、定时备份或生产RTO。首次发布前仍需经Owner授权在目标环境完成恢复。回退见 `rollback-plan.md`。

原 Compose 的 PostgreSQL17卷错误挂到 `/var/lib/postgresql`，本次改为 `/var/lib/postgresql/data`；依据[官方镜像说明](https://hub.docker.com/_/postgres)。若此前已用旧模板运行，可能数据实际在匿名子卷；**先识别并备份现有卷，不得直接重建容器/删卷或假定改路径会自动搬迁**。本次没有启动Docker、迁移任何卷或宣称容器持久性已经实测。
