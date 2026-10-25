# TravelWise V1 正式生产安全热修复报告

日期：2026-10-25（Asia/Hong_Kong）。生产站点：[https://travelwise.slag888.top](https://travelwise.slag888.top)。本轮依据 Owner 明确授权执行一次 V1 安全热修复；最终线上 Next.js 16.4.3 已生效。

## 发布来源与哈希

| 项目 | 核验结果 |
| --- | --- |
| 原生产 Commit | `f2c85d1a8a86e522085f1ef3e53b240d7b56c212` |
| 安全依赖 Commit | `8c15ae20af85e10270341625b7e69b49a3d84628` |
| 实际发布源 Commit | `5fd7f31c37ede0f0a9f077a2837a29bc2350f155` |
| 本轮开始时安全分支 HEAD | `a0192bed9c15d373645d8f9d981c45a31475e9ed` |
| Linux standalone 包 | `travelwise-linux-x64-security-5fd7f31c37ede0f0a9f077a2837a29bc2350f155.tar.gz` |
| 包大小 | 12,990,734 bytes |
| 包 SHA-256 | `e16a8f3f61541f0bf7d9aa18b04a934c7a2ec5c79447f16a87cd72e8860f7df6` |
| 源锁文件 SHA-256 | `b4b1fc8076736dda2cb278e1981c9101859ce017a4b4ac9f566cdeab881e5a44` |
| 实际运行环境 | Linux x64 / Ubuntu 22.04 / Node v24.21.0 / Next.js 16.4.3 |

文件名差异有完整提交链依据：`a0192bed` 是 `5fd7f31c` 的直接子提交，只修改 `PROJECT_STATUS.md`、`README.md` 并新增安全验收报告和证据 JSON。两者业务源码、构建配置、依赖锁文件完全一致。实际发布 Commit 应记录为 `5fd7f31c`，不能将后补文档提交冒充构建源。

本轮从 Git 重新导出 `5fd7f31c`，与原打包源码归档及 Linux 构建目录逐文件比较：271 个源码文件全部一致。发布包内 1,691 个普通文件与该 Linux 构建的 standalone 输出逐字节一致；本地、上传后及解包时的 SHA-256 均与授权值一致。读取包内 `RELEASE_MANIFEST.json` 并核对 Next 16.4.3、React/React DOM 19.3.0、sharp 0.35.5；构建安装目录及锁文件确认 Zod 4.6.7。包不含环境文件、密钥、数据库、Windows 二进制或迁移工具。未重新打包，也未在 VPS 构建、安装依赖或修改业务代码。

`src/`、`drizzle/` 和 `next.config.ts` 与原生产基线完全一致。只有依赖补丁、README、验收辅助脚本及文档变化；没有 V1.1-A、V1.1-B、AI 或雷达功能。包内路由清单与实际 Owner 请求均确认 `/admin/radar`、`/admin/smart-entry` 不存在（404），包内没有 `0007`。

已复核原验收报告与实际日志：38 单元、67 完整生产模式数据库 E2E（5 个既有重复截图跳过）、16 个最终 Linux 包桌面/移动冒烟通过，Linux 图片编解码与优化通过。原验收记录另包含 25 项 PostgreSQL 17 集成测试。由于构建输入和包内文件一致，本轮复用已验收产物，新增核验真实生产切换与 HTTPS 业务行为；没有将开发模式失败记录当作通过。

## 生产预检及可恢复备份

- 原 `current` 指向 `f2c85d1`，原实际进程运行 Next 16.4.0；TravelWise、PostgreSQL 17.11、Blue Room 均 active。
- VPS 根盘约 11 GiB 可用；切换前后可用内存约 3.1 GiB、Swap 未使用。最终 TravelWise 内存 104,697,856 bytes，现有 `MemoryHigh=448M` / `MemoryMax=512M` 未变。
- 主机已有约 2.7–3.2 的 load average；观察到既有 `dropdb` 进程，本次没有启动生产 `dropdb`、终止这些进程或处理无关任务。核心服务及本轮真实请求均通过，未发生 OOM 或自动重启。
- 生产库通过只读事务记录 23 张 public 表及 Drizzle 迁移表的行数和 SHA-256、schema SHA-256、迁移数和序列状态；最终逐项一致。始终为 7 条迁移（0000–0006），迁移序列 last_value=7，无未验证约束。

最近备份为 `travelwise-prod-20261024T194507Z.dump`，生成于 **2026-10-25 03:45:07 HKT**，84,320 bytes，SHA-256：

`3955abb05de60a98ef16f671f455bd6dda79a19afc9e9680c2f4ca60f0785766`

已从既有 R2 `travelwise-prod/` 前缀读取并下载 dump、list、sha256、manifest 四类对象；对象长度、内容及 dump 哈希均与 VPS 本地备份一致。将下载的 dump 使用 PostgreSQL 17.11 恢复到本机独立 `127.0.0.1:5558` 的新隔离库，24 张表的行数及内容指纹与当前生产完全一致，约束检查通过；隔离实例随后停止。没有恢复或写入生产库，没有上传、覆盖或删除 R2 对象，没有触发会执行保留清理的备份脚本。

## 受控切换及首次自动回滚

新版本目录：

`/srv/travelwise/releases/5fd7f31c37ede0f0a9f077a2837a29bc2350f155`

旧版本完整保留：

`/srv/travelwise/releases/f2c85d1a8a86e522085f1ef3e53b240d7b56c212`

分别约 46 MiB / 47 MiB。旧 `server.js`、`.next/BUILD_ID`、静态资源、运行依赖及既有生产环境文件保留可用。新目录使用现有 `travelwise` 用户权限；服务继续复用 `/usr/bin/node`、`/etc/travelwise/production.env` 和 `127.0.0.1:3210`。没有修改 systemd unit 或新增服务。

| 时间（HKT） | 操作与结果 |
| --- | --- |
| 15:01:10 | 原生产版本线上基线冒烟 PASS |
| 15:02:14–15:02:16 | 首次原子替换 `current` 并仅重启 TravelWise，新版就绪 |
| 15:02:43 | 首次新版完整业务冒烟 PASS |
| 首次日志检查阶段 | 本轮验收脚本的 ISO `T/Z` 时间格式被旧版 `journalctl` 拒绝，保护流程自动恢复旧版本，`ROLLBACK=PASS` |
| 15:04:09–15:04:12 | 修正本地运维验收脚本后再次原子切换，新版就绪 |
| 15:04:42 | 第二次新版完整业务冒烟 PASS |
| 15:04:46 | 数据库、配置、服务、备份 timer、Blue Room、当前实例日志最终核验 PASS |

首次回滚由验收工具错误触发，未发现应用功能故障；相关记录保存在 `.cache/security-hotfix/attempt-1-*` 及 VPS 暂存目录的 `attempt-1/`。修正的是独立运维检查脚本，没有现场修改业务代码。日志改用兼容时间格式，并以当前 systemd InvocationID 限定实例。受控停止时旧实例曾按现有信号处理返回 130；最终当前实例 `Result=success`、`NRestarts=0`，运行日志没有错误指标。

最终 `MainPID=588594`，`/proc/588594/cwd` 与 `current` 均解析到新版本。该进程目录内 Next package 为 **16.4.3**，当前 InvocationID `b8f8e0632a774db296f87af53b905738` 的启动日志也为 **Next.js 16.4.3**。切换过程中仅有 TravelWise 重启造成的短暂连接中断。

## 线上验收

| 验收项 | 实际结果 |
| --- | --- |
| HTTPS 与跳转 | Chromium 正常验证真实证书；HTTPS 200、HTTP 308 |
| 核心页面 | 首页、活动、攻略、计算中心、三计算器、登录页 8 个公开路径均 200；CSS/JS 200 |
| 登录/退出 | 真实 Owner 表单登录进入后台；退出后会话 Cookie 删除、私人接口 401 |
| Secure Cookie | Secure、HttpOnly、SameSite=Lax、Path=/；未保存或输出 Cookie 值 |
| 安全响应头 | HSTS、nosniff、CSP frame-ancestors 存在；既有 nginx/应用重复 nosniff 值一致，未改配置 |
| 管理员权限 | 6 个 Owner 管理路径 200；匿名管理页重定向登录，匿名管理写入 401 |
| 私人隔离 | 5 类匿名私人读取均 401，伪造身份头 401；Owner 会话与匿名上下文隔离；跨来源私人写入 403 |
| 三类计算器 | 房价估值修改、未知叠加假设模拟、活动增量成本计算的结果断言均通过 |
| 会员权益/积分流水/收益 | `/me` 对应分区及私人 API 正常，现有空状态正确；升级前后私人摘要 SHA-256 完全一致 |
| 手机界面 | 390px 的个人工作台和三类计算器无横向溢出 |
| 浏览器脚本 | pageerror=0 |
| V1.1 隔离 | 两个未发布管理员入口均 404，未执行 `0007` |

正式库目前会员钱包、积分批次/流水、收益等记录为零；本轮对这些功能进行**现有生产数据的只读和空状态验收**。未向正式库创建测试会员、活动、积分、收益或计算历史，未以空状态冒充本轮非空写入测试；非空业务写入保障来自此前已通过的隔离验收及本轮产物一致性核验。匿名空请求只用于确认服务端拒绝，未发生业务写入。Owner 读取会执行既有 Owner 映射的冲突忽略逻辑，最终逐表摘要确认未改变任何记录。

最终生产 schema SHA-256 仍为：

`c3464b67e7533ebe59dfbfb7f0f894d1d8a4bfa30fb9802dbce0c7b0e960993c`

## 发布后基础设施检查

- TravelWise active/running，`Result=success`，`NRestarts=0`；当前实例启动版本 16.4.3，无错误指标。
- PostgreSQL active/running，PID 754 未变，未重启，正式表内容/schema/序列均未变。
- `travelwise-db-backup.timer` active/waiting，最近触发 2026-10-25 03:45:07 HKT，最近 service 结果 success；下一次为 2026-10-26 03:45 HKT。该未来执行尚未发生，本报告未声称已验证下一次备份成功。
- Blue Room active/running，PID 768 未变、`NRestarts=0`；`https://blue.slag888.top/login` 前后均 200；备份 timer active，最近备份 success，下一次 2026-10-26 03:30 HKT。
- TravelWise unit、生产环境文件、nginx 站点、备份脚本/units 以及 Blue Room units 的 SHA-256 前后完全一致；Blue Room 应用、数据与备份未修改。
- 无生产迁移、seed、db:init、数据重置、破坏性 SQL、生产 `dropdb` 或旧版本删除；无 nginx/SSH/防火墙变更，无 push、无 V1.1 发布。

## 快速回滚入口

已准备且在本轮成功执行过的 root-only 回滚脚本：

```bash
bash /srv/travelwise/hotfix-20261025/rollback.sh
```

脚本原子将 `current` 恢复到旧 `f2c85d1` release，只重启 `travelwise.service` 并验证 loopback 健康。旧运行文件与同一生产环境配置仍完整，回滚不要求恢复数据库。回滚后应复核 HTTPS、真实登录/退出及服务状态。

旧版本为 Next 16.4.0，回滚会撤回安全补丁，只用于出现严重异常时的临时恢复；当前最终状态已经重新前滚到 16.4.3。没有执行数据库回滚或覆盖。

## 证据与最终状态

可提交的脱敏证据：`docs/operations/security-hotfix-deployment-evidence-2026-10-25.json`。原始脱敏核验结果、复现脚本与本地隔离恢复文件在本 worktree 被忽略的 `.cache/security-hotfix/`。VPS 运维暂存位于 `/var/tmp/travelwise-security-hotfix-20261025/`；永久回滚入口位于 `/srv/travelwise/hotfix-20261025/`。凭据仅在原有受保护位置及执行内存使用，未写入报告、命令参数、Git 或浏览器存储文件。

```text
SECURITY_HOTFIX_DEPLOYMENT=PASS
NEXTJS_PRODUCTION_VERSION=16.4.3
V1_PRODUCTION_SMOKE=PASS
PRODUCTION_DATABASE_UNCHANGED=YES
BLUE_ROOM_HEALTH=PASS
ROLLBACK_READY=YES
```

TravelWise V1 线上安全补丁正式生效。本次任务到此停止，不进入下一阶段开发。
