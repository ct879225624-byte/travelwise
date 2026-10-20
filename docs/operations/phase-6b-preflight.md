# TravelWise Phase 6B-0 Owner Release Review 与生产预检

执行日期：2026-10-20（Asia/Hong_Kong）。冻结基线：`15f29c2dcfccad6a69735074ee84676b1f55cfd0`。本轮只进行本地文档、代码和 Git 只读审查；没有 SSH 到东京 VPS，没有安装软件、创建服务、修改 nginx、修改 PostgreSQL、执行迁移、上传发布包或部署。

## 结论

Phase 6A 的软件能力适合 Owner-only Private Beta。正式内容只有一条活动和一篇攻略，动态会员资格、积分有效期、具体倍数、优惠叠加、库存和账户达标情况仍需人工维护，因此不适合公开发布成熟的自动优惠情报服务。

目标东京 VPS 没有提供可用的只读 SSH 主机、账号或授权凭据。本报告不会猜测 Blue Room 的资源、端口、代理或备份状态；这些项目均标记为未实测。Phase 6B-0 可以提交 Owner 评审，但不能把本地兼容性当成目标主机验收。

## 发布基线复核

### Git 与报告

- 当前分支：`codex/phase6a-release-readiness`。
- 当前 HEAD：`15f29c2dcfccad6a69735074ee84676b1f55cfd0`，与 Owner 提供的冻结 Commit 一致。
- 工作区：clean；本轮尚未修改源码或配置。
- Phase 6A：`TRAVELWISE_PHASE_6A_GATE=PASS`、`SOFTWARE_READINESS=PASS`、`CONTENT_READINESS=LIMITED`、`SECURITY_GATE=PASS`、`BACKUP_RESTORE_GATE=PASS`。
- 未关闭问题：P2 包括首标题层级、已发布内容编辑时“保存草稿”文案、单进程登录限流、JWT 无即时撤销、nonce CSP、完整无障碍和真机范围；P3 包括旧文案、后台英文枚举和字段说明便利性。这些不阻止 Private Beta，但需要在正式公开前评估。

### 配置与管理员初始化

生产配置来自 `.env.production.example`，至少需要：

| 配置 | 生产要求 |
| --- | --- |
| `NODE_ENV` | `production` |
| `TRAVELWISE_DATA_SOURCE` | `postgres`；生产拒绝 `demo` |
| `DATABASE_URL` | TravelWise 专用 PostgreSQL 数据库、非超级用户、仅 loopback 或私网 |
| `AUTH_SECRET` | 独立高熵 Secret，不能复用开发或测试值 |
| `AUTH_URL` | 最终 HTTPS 域名，必须与可信反向代理一致 |
| `ADMIN_EMAIL` | Owner 唯一邮箱 |
| `ADMIN_PASSWORD_HASH` | Owner 新密码的 bcrypt hash，12 rounds，密码 UTF-8 不超过 72 字节 |
| `HOSTNAME` / `PORT` | 仅监听 loopback，例如 `127.0.0.1:3210` |

管理员初始化流程是：Owner 在可信终端通过标准输入生成 hash，将 hash 写入受保护的生产环境文件，启动空库应用后首次登录建立 Owner。不得导入本地测试邮箱、测试 hash、Cookie 或 Auth.js token。真实环境文件应位于 `/etc/travelwise/production.env`，权限 0600，不进入 Git、镜像、公开目录或备份报告。

### 构建、迁移和 DEMO 边界

生产构建是 Next standalone 编译产物，页面使用动态 PostgreSQL 读取；构建阶段不复制本地数据库，也不把本地测试数据打进构建目录。运行时 `readEnvironment()` 在 `NODE_ENV=production` 时拒绝 `TRAVELWISE_DATA_SOURCE=demo`，公开查询在生产过滤 `is_demo`，数据库故障不会回退到 DEMO 夹具。

`scripts/seed.ts` 明确拒绝 `NODE_ENV=production`、非本机主机和 `_test` 数据库；它调用的是开发 DEMO seed，生产禁止执行。`scripts/init-reference-data.ts` 不导入 DEMO seed，只幂等初始化锦江荟计划和 12 个攻略分类。生产顺序应为迁移 0000→0006，再 `db:init`；生产禁止 `db:seed`。

生产空库不得复制开发库。开发库中曾发现旧 E2E 活动、示例来源和私人验收记录；Phase 6A 已在本地备份后清理，但这些记录仍属于开发环境，不应作为生产迁移源。生产正式内容应由 Owner 依据 `docs/content-audit.md` 逐条审核后录入：当前候选是一条浦发锦江活动和一篇基础攻略。所有 `is_demo=true` 活动、规则、来源和攻略都禁止导入。

### 兼容性和资源门槛

目标主机最低按部署方案准备 2 vCPU、2 GB RAM、20 GB SSD，并预留构建时约 4 GB 可用内存、备份和至少两份发布包空间。正式结论仍需实测可用内存、Swap、磁盘和 inode；小数据恢复时间不能推导生产 RTO。应用要求 Node `>=24.0.0 <25`、PostgreSQL 17 兼容客户端和 Linux standalone 构建，PG 必须只监听 loopback 或私网。若现有主机版本不满足，停止在服务器安装或升级，先由 Owner 决定独立构建/运行方案。

## VPS 只读检查状态

目标为已运行 Blue Room 的东京 VPS。本轮没有 SSH 访问条件，因此以下项目全部是**未实测**：

- Ubuntu 版本、内核和 CPU 架构。
- CPU 核数、内存、Swap、磁盘容量、inode 和剩余空间。
- Blue Room 及其他主要进程的 CPU/内存使用。
- Node.js、PostgreSQL、Docker、nginx、systemd 的版本和运行状态。
- TCP/UDP 监听端口、80/443 占用和应用 loopback 端口可用性。
- DNS、HTTPS 证书、反向代理站点结构和可信转发头策略。
- 现有备份计时器、备份目录、最近成功时间、保留数量和剩余容量。
- 防火墙规则、SSH 监听、密码登录和 root 登录策略。
- Blue Room 的服务用户、目录、数据库、日志和备份隔离。

Owner 提供只读 SSH 授权后，下一轮只收集摘要，不复制秘密、不读取应用数据库内容、不输出环境变量。建议检查命令如下，均为只读：

```bash
cat /etc/os-release
uname -m && nproc
free -h && swapon --show
df -hT && df -ih
ps -eo user,pid,ppid,%cpu,%mem,cmd --sort=-%cpu | head -40
systemctl --type=service --state=running --no-pager
node --version; psql --version; docker --version; nginx -v
ss -lntup
systemctl list-timers --all --no-pager
sudo ufw status verbose || true
sudo sshd -T | grep -E '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication) '
```

Blue Room 只能读取服务状态和资源摘要，例如 `systemctl status blue-room.service --no-pager`、`systemctl show blue-room.service -p User,Group,WorkingDirectory,ExecStart,FragmentPath`。不得使用 `nginx -T`、`systemctl cat` 或读取 `.env` 以避免把其他项目的 Secret 带入日志；代理配置需要由 Owner 提供经过脱敏的结构摘要。

## 推荐隔离方案

推荐沿用目标机已有的 systemd 运行方式，不为架构统一迁移 Blue Room，也不默认引入 Docker：

| 资源 | TravelWise 独立值 | 约束 |
| --- | --- | --- |
| 域名 | Owner 批准的独立子域，例如 `travelwise.example.com` | 不复用 Blue Room Cookie、站点或证书配置；DNS/TLS 单独核验 |
| OS 用户 | `travelwise` | 不使用 Blue Room 用户，不使用 root 运行 Node |
| 发布目录 | `/srv/travelwise/releases/<sha>` 与 `/srv/travelwise/current` | 每个 SHA 保留可回退包，目录权限只给服务用户 |
| 环境文件 | `/etc/travelwise/production.env` | root 所有、0600，独立 Secret |
| 服务 | `travelwise.service` | 独立 systemd unit、日志标识和重启策略 |
| Node 监听 | `127.0.0.1:3210` | 不开放公网；由现有反代按独立站点转发 |
| PostgreSQL | `travelwise_prod` / `travelwise_app` | 独立数据库和账号，非超级用户，不设置公网端口 |
| 备份 | `/var/backups/travelwise` | 独立目录、保留策略和校验文件，不写 Blue Room 备份目录 |
| 日志 | journald 的 `travelwise.service` | 不记录 Secret、Cookie、SQL 参数和私人记录 |

Docker 只有在目标机已有可审计的 Docker 运维方式、资源和备份能力，并且 Owner 单独批准独立 Compose project、network、volume、端口和数据库后才考虑。若 Blue Room 使用 systemd，systemd standalone 是更小的变更面和更容易回退的方案。

## Private Beta 策略

首次上线保持人工辅助模式：

- 不开放公开注册；只有 Owner 邮箱能建立和读取私人数据。
- 公开活动和攻略按 Owner 需要通过独立域名或代理访问控制限制；私人 `/me`、后台和个人 API 不能缓存。
- 未核实内容只能显示待核实或需复核，不生成确定优惠建议。
- 不导入 DEMO、不复制测试积分、虚构收益、保存方案或本地管理员。
- 不自动登录锦江荟，不自动订房、报名、领奖或读取银行账户。
- 不启用未经审查的数据爬取；来源由 Owner 手工维护并保留证据。
- 公网登录前必须由反向代理或边界层提供 `/api/auth/*` 与管理员登录 Server Action 的限速；应用内单进程限流不适合作为多副本或边界防护。

## 下一阶段执行方案

### 只读检查

1. Owner 提供东京 VPS 的主机名、临时只读 SSH 账号、SSH 公钥方式和检查时间窗口。
2. 只读记录 OS/架构/资源/端口/服务/防火墙/备份摘要，并对 Blue Room 只记录状态和资源占用。
3. 核对 Node 24、PostgreSQL 17、磁盘和内存是否满足要求；确认 3210、TravelWise 目录、备份目录和域名没有与 Blue Room 冲突。
4. 记录 `VPS_CAPACITY` 与 `BLUE_ROOM_ISOLATION`，证据中不保存其他项目 Secret 或数据库内容。

### 经 Owner 单独授权后的可逆变更

1. 创建 `travelwise` OS 用户、发布目录、日志标识和受限权限。
2. 创建独立 nginx/Caddy 站点文件、systemd unit、loopback 端口和备份 timer；每步保存原配置摘要，先用 `nginx -t` 和 `systemd-analyze verify` 检查。
3. 上传 Linux 环境中构建的 standalone 包和迁移 checkout；应用包使用目标 SHA，不能使用 Windows 构建目录中的 junction。
4. 配置独立环境文件、HTTPS 域名和代理可信头；启动前检查 `DATABASE_URL`、`AUTH_SECRET`、测试变量和 DEMO 配置没有进入生产文件。

计划命令（仅下一阶段获批后执行，路径和服务名须先按只读结果替换）：

```bash
cd /srv/travelwise/releases/15f29c2
npm ci
npm run check
npm run build
# 从包含 drizzle/ 和 scripts/ 的完整 checkout 执行，不从 standalone 目录执行迁移
npm run db:migrate
npm run db:init
sudo systemctl daemon-reload
sudo systemctl enable --now travelwise.service
curl --fail --silent --show-error https://travelwise.example.com/discover
```

其中 `npm ci`、check 和 build 在独立 Linux 构建目录完成；数据库命令和 service 操作都会改变目标环境，必须有单独授权。生产禁止 `npm run db:seed`，首次正式内容由 Owner 登录后台逐条录入。

### 会产生数据或 schema 变化的操作

1. 创建空 `travelwise_prod` 数据库和非超级用户 `travelwise_app`。
2. 使用受保护的 `PGPASSFILE` 执行 `npm run db:migrate`，确认 0000→0006 完整且重复运行无变化。
3. 执行 `npm run db:init`；禁止 `npm run db:seed`。
4. 生成首次生产备份和 SHA256，恢复到新命名的临时库，核对表数量、约束和应用读取后才录入正式内容。
5. Owner 逐条录入和发布已核实活动/攻略，保留来源、核实时间和审核审计。

## 生产冒烟与 Blue Room 保护

部署授权后，TravelWise 首次冒烟顺序为：

1. `pg_isready`、`GET /discover` 返回 200 且内容来自 PostgreSQL。
2. HTTPS 重定向、安全响应头、Secure/HttpOnly/SameSite Cookie、登录失败处理和退出 401。
3. Owner 登录 `/me` 与 `/admin`；确认空库无私人资产、无 DEMO、无旧测试活动。
4. 手工验证一条已审查活动和攻略；核对活动草稿不会公开，来源、规则版本和归档状态可追溯。
5. 小额测试一笔积分资产操作，核对批次余额、流水、奖励和审计；测试数据必须明确标识并按 Owner 决定是否清理。
6. 通过站点、服务、数据库和日志检查确认 Blue Room 的进程、端口、HTTP 状态、数据库连接和备份最近成功时间没有变化。

失败时停止写入，保留日志和备份；应用问题先切回上一份 standalone 包。迁移失败不能用 down migration 盲目反向执行；恢复必须到新数据库，完成逐表和应用核对后再切换连接。具体步骤见 `backup-restore.md` 与 `rollback-plan.md`。

## 风险与 Owner 授权清单

当前风险：VPS 容量和 Blue Room 隔离未实测；Node/PostgreSQL/反代版本未知；域名和 TLS 未核验；定时备份和离机副本未知；Private Beta 内容覆盖有限；单进程登录限流、JWT 无即时撤销和非 nonce CSP 仍是已知边界；Linux 构建、systemd 重启和真实生产恢复尚未演练。

下一阶段需要 Owner 明确授权：

- 只读 SSH 检查东京 VPS，以及检查时间窗口和脱敏记录范围。
- 使用的域名/子域、反代类型、loopback 端口、OS 用户、目录、服务名和备份目录。
- 创建 TravelWise OS 用户、systemd/反代配置、PostgreSQL 数据库和账号。
- 上传发布包、执行迁移、`db:init`、首次备份和恢复验证。
- Owner 管理员初始化、正式内容录入和 Private Beta 访问名单。
- 生产冒烟、备份 timer、监控告警和回滚演练。

## Phase 6B-0 Gate

```text
TRAVELWISE_PHASE_6B_PREFLIGHT=BLOCKED
VPS_CAPACITY=UNVERIFIED
BLUE_ROOM_ISOLATION=UNVERIFIED
PRIVATE_BETA_READINESS=YES
PUBLIC_LAUNCH_READINESS=NO
PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED
```

`PRIVATE_BETA_READINESS=YES` 表示软件和当前人工内容策略适合 Owner-only 试运行；它不表示目标 VPS 已通过容量、隔离、HTTPS 或备份验收。`TRAVELWISE_PHASE_6B_PREFLIGHT=BLOCKED` 仅由缺少目标 VPS 只读证据造成；获得只读授权后继续预检，不得自动进入部署。
