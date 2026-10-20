# V1 部署准备方案（未执行部署）

日期：2026-10-20（Asia/Hong_Kong）。只准备 Owner Release Review，未连接 VPS、未检查其他项目、未发布。软件验收不等于 Linux/生产环境验收。

## 方案与资源前提

最小目标：Ubuntu/Debian 独立系统用户 + Node 24.x 单实例 standalone 服务 + PostgreSQL 17 + 现有经授权的 HTTPS 反向代理。不要求为本项目引入 Docker；现有 `compose.yaml` 是本地数据库备用方案，不是完整生产编排。

建议为小型自用预留 2 vCPU、2 GB RAM、20 GB SSD，并留至少两份数据库/发布包空间；构建建议 4 GB 可用内存或在隔离 Linux CI 构建。以上是预算起点，没有做生产容量压测。上线前 Owner 必须核实 OS、架构、Node/PG 版本、内存、磁盘及 inode、DNS、80/443 出入站、备份目的地和监控资源，不能假定已具备。没有新增付费服务。

若 VPS 有其他项目：经 Owner 授权后单独盘点；不在本阶段访问。使用独立 `travelwise` OS 用户、`/srv/travelwise/releases/<sha>` 和 `current` 链接、独立 `travelwise_prod` 数据库与非超级用户角色、独立 `/var/backups/travelwise`、独立 systemd unit、域名/代理站点及经确认未占用的 127.0.0.1:3210。不要覆盖其他站点代理配置、端口、数据库、卷或 systemd 服务。PG 若共享实例，收紧跨库 CONNECT/角色权限；首选本项目专用实例。Docker 备选应使用专用 Compose project/network/volume，DB 不设置公网 ports。

## 配置与秘密

参考根目录 `.env.production.example`；真实环境文件放 `/etc/travelwise/production.env`，root 所有、0600，由 systemd 加载，不入 Git、镜像、公开目录或备份报告。

| 变量 | 要求 |
| --- | --- |
| NODE_ENV | production |
| TRAVELWISE_DATA_SOURCE | postgres；生产拒绝 demo |
| DATABASE_URL | 独立生产库，非超级用户，URL 转义密码；仅 loopback/private network，远程时校验证书 |
| AUTH_SECRET | 独立随机高熵 Secret（如安全生成 32 字节以上），与数据库分开加密保存；轮换使全部会话失效 |
| AUTH_URL | 唯一 `https://你的域名`，与可信代理 Host 一致 |
| ADMIN_EMAIL | Owner 真实邮箱，唯一身份；变更前核实私人 owners.auth_subject 映射，不自动接管旧 Owner |
| ADMIN_PASSWORD_HASH | bcrypt 12 rounds，专用强密码、12字符以上且 UTF-8 不超过72字节；无默认密码 |
| HOSTNAME / PORT | standalone 使用 127.0.0.1 / 独占端口（示例3210），不暴露应用端口 |

`TEST_DATABASE_URL`、测试 Auth Secret/账户、DEMO 和开发 Seed 不进入生产配置。应用无公开注册；单进程登录冷却不是多节点共享限流。V1 先单实例；公网暴露前必须在所选反代/边界层配置登录POST限速，覆盖 `/api/auth/*` 与 `/admin/login` 的 Server Action，不能只限制一个回调。多副本前须共享限流。

管理员初始化：在可信终端关闭命令回显，通过标准输入生成 hash，手工安全写入环境文件（输出的 hash 也不贴进聊天/日志）：

```bash
read -rsp 'Owner password: ' tw_password
printf '%s' "$tw_password" | npm run admin:hash -- --stdin
unset tw_password
```

首次登录由服务建立 Owner。无后台测试鉴权绕过。没有官方锦江账号、银行账号、验证码或 Cookie 导入流程。

## 数据初始化顺序

1. Owner 批准部署后，由管理员创建独立角色/空数据库；SCRAM，PG 监听 loopback、`pg_hba.conf` 限制专用角色/库；拒绝公网5432。不把应用角色设为超级用户或允许建角色/建库。
2. 在独立 Linux 构建环境用 lockfile `npm ci`，执行 check/tests/build；从确切提交构建，保存 SHA 与依赖清单。Windows standalone 中的 junction 不能当作可移植 Linux 产物。
3. 在完整发布 checkout（包含 `scripts`、`drizzle`、`src` 及迁移所需开发工具）注入生产配置执行 `npm run db:migrate`，再执行 `npm run db:init`。后者只创建锦江荟计划和12个攻略分类，没有正式内容/证据/私人数据，允许生产且可重跑。不要设置 demo；迁移顺序 0000→0006，由 Drizzle journal 控制，重复执行不重放。0006仅取消来源URL全局唯一，允许每版本独立采集同URL，保留所有既有行。standalone 包不包含迁移 CLI，须保留专用迁移作业/checkout，禁止尝试从只含 server.js 的包迁移。
4. **生产禁止 `db:seed`**。现有开发库被历史 E2E 污染，禁止整库复制；生产从空内容库起步。Owner 登录后台逐条审核本次已核官方来源和适用规则后录入/发布；详见 `../content-audit.md`。不自动导入本地正式或 DEMO 内容。
5. 发布包含 `.next/standalone/`、`public/`、`.next/static/`（后两者放到 standalone 对应目录），并在受控目录保存上述迁移 checkout。按本地 Next bundled output guide 组装，不使用 Windows 路径构建产物上线。
6. 先启动 loopback 服务验证日志和读写，再在 Owner 授权后接 HTTPS 代理；本阶段未执行这些生产步骤。

## 服务与 HTTPS 配置示例（待目标主机复核）

systemd 的最小配置；`/usr/bin/node` 必须替换为目标机已核 Node24 绝对路径，WorkingDirectory 指向包含 server.js/static/public 的发布包：

```ini
[Unit]
Description=TravelWise V1
After=network.target postgresql.service
[Service]
User=travelwise
Group=travelwise
WorkingDirectory=/srv/travelwise/current
EnvironmentFile=/etc/travelwise/production.env
ExecStart=/usr/bin/node server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
UMask=0077
[Install]
WantedBy=multi-user.target
```

如果未来启用图片/其他磁盘缓存，先核实需要的可写目录，仅放开本项目缓存路径。现有 V1 无上传。进程 stdout/stderr 进入 journald，限制日志配额/留存；不要打印环境、SQL参数、个人记录或认证 Cookie。内部操作留在数据库 audit_logs，仍须备份。

Caddy 站点示意（域名必须由 Owner 配置有效 DNS）：

```caddyfile
travelwise.example.invalid {
    reverse_proxy 127.0.0.1:3210 {
        header_up Host {host}
        header_up X-Forwarded-Host {host}
        header_up X-Forwarded-Proto {scheme}
    }
    header Strict-Transport-Security "max-age=31536000"
}
```

使用目标代理的可信头策略，清除客户端伪造的转发头，不对外暴露 Node。不要给私人页/API启用公共缓存，不给写接口加宽松 CORS。HTTPS 下 Auth.js 会话必须 Secure、HttpOnly、SameSite=Lax；实际域名 Cookie、证书、CSRF/Host 行为须在首次上线验收。应用 CSP 当前限制 frame/object/base，未启用 nonce 脚本策略；现有纯文本显示及受限 URL 是主 XSS 防线。Caddy 行为依据[官方反代文档](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)，本机未运行 Caddy/TLS。

## 健康、监控与升级

V1 用 `GET /discover` 作为应用+数据库读取探测（期望200及预期页面文案；无单独 health API），另用 `pg_isready` 检查DB连接接受状态。两者不能代替登录后数据核对。经授权的外部监测每分钟探测，连续失败告警；监测进程重启、HTTP5xx、PG连接、磁盘/备份大小/最近成功时间。站内待办不会在关闭网站时推送。

每天一致性备份，至少本地7份和一个独立加密副本；Owner 核定容量/留存、离机目的地、密钥与责任人。目标 RPO≤24h、RTO≤60min，仅为运维目标，本机小数据恢复时间不代表生产保证。每月至少恢复一次到独立验收库，执行账目及历史核对。

升级：确认干净提交→隔离回归→Linux构建→进入维护窗口停止写入→备份并核对→迁移→切换 current→启动→Owner 冒烟→退出维护。数据库迁移不与两版应用并行写。失败按 `rollback-plan.md`；不自动执行 down migration。

## 首次上线必须完成的 Owner 清单

- [ ] 审阅 Phase6A Gate、内容限制和未关闭P2；明确授权 Phase6B/部署。
- [ ] 实际主机资源/隔离/端口/磁盘核验；操作仅限授权目标。
- [ ] Linux构建和服务启动、重启自恢复；生产秘密独立保存，无测试账户/DEMO。
- [ ] PG非公网、最小权限、迁移一次及重跑、空内容库及Owner审核录入。
- [ ] 域名/TLS、HTTP跳HTTPS、安全Cookie、Host/Origin、退出/过期/非法登录与私人缓存检查。
- [ ] 生产域名375/390px操作、三计算器、活动维护/归档、Owner积分/收益小额人工核对。
- [ ] 真实备份任务、离机加密副本、独立恢复、日志告警、回滚包和负责人。

`PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`。以上均为将来经授权的步骤，不是生产测试结果。
