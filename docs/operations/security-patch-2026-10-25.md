# TravelWise V1 紧急安全补丁（2026-10-25）

## 范围与基线

独立 worktree：`D:/Codex/work/travelwise-security-next-16.4.3`；安全分支：`codex/security-next-16.4.3`；正式应用基线：`f2c85d1a8a86e522085f1ef3e53b240d7b56c212`。没有把 V1.1 功能、0007 迁移或 AI 代码带入本补丁。

本轮通过已有 SSH 访问能力仅执行只读版本/路径查询、备份脚本语法和摘要检查，以及备份 unit/timer 状态读取。线上 `current` 实际指向正式基线 release，实际安装版本为 Next.js 16.4.0、React/React DOM 19.3.0、sharp 0.35.5，Node 24.21.0。未访问正式数据库、未修改 VPS、SSH 配置、nginx、Blue Room、R2 对象或正式数据；未 push、未部署。

原 Linux 发布包 SHA-256 为 `bab28845f13783b570537d9c5b3ae2d6001d37d3366bf39166e55197fe109dac`，与正式报告一致；包内依赖版本也与线上只读查验一致。

## 漏洞与最小修复

[Next.js 2026-10-14 官方公告](https://nextjs.org/blog/nextjs-security-update-october-14-2026) 当日修复版本为 16.4.1；本次采用 [2026-10-23 已发布稳定版本 16.4.3](https://github.com/vercel/next.js/releases/tag/v16.4.3)，包含上述修复及后续稳定补丁。

| 漏洞 | 对基线的评估 | 补丁 |
| --- | --- | --- |
| [GHSA-673q-mjm6-r5xr](https://github.com/vercel/next.js/security/advisories/GHSA-673q-mjm6-r5xr)：Cache Components/typed arrays RCE | 16.4.0 位于受影响范围；当前未启用 Cache Components，也未发现 `use cache` 函数 | Next 16.4.3 更新其捆绑 RSC 实现，遵循官方要求升级 |
| [CVE-2026-96889 / GHSA-2464-fhr4-w9xw](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw)：glibc Linux SVG 图片优化 RCE | sharp 已为 0.35.5，满足公告 workaround；仍升级框架依赖下限 | Next 16.4.3 要求 sharp `^0.35.5`；Linux 包实际含 sharp 0.35.5 / libvips 8.18.7 |
| [GHSA-p3m5-59mp-jv5r](https://github.com/vercel/next.js/security/advisories/GHSA-p3m5-59mp-jv5r)：Server Actions DoS | App Router 存在登录和 CMS Server Actions，适用 | Next 16.4.3，公开公告修复下限 16.4.1 |
| npm audit 报告的 Zod `GHSA-mrhx-c7xc-m3w5` 内存耗尽 | 直接生产依赖 4.6.5 低于修复下限 4.6.6 | Zod 4.6.7 |

React 上游两份公告针对 `react-server-dom-*`：[RCE](https://github.com/react/react/security/advisories/GHSA-xqc2-xf4c-x3h3)、[Server Functions DoS](https://github.com/react/react/security/advisories/GHSA-h3gv-c5rc-p453)。本项目未直接安装这些包，App Router 的 RSC 代码随 Next.js 捆绑修复；顶层 `react`/`react-dom` 维持 19.3.0，未将顶层 React 版本误当作捆绑 RSC 是否修复的依据。

直接改动仅 `next` / `eslint-config-next` 16.4.0→16.4.3、`zod` 4.6.5→4.6.7 及锁文件必要的 Next 家族条目。已移除 npm 产生的无关 Tailwind WASM 元数据漂移；未批量升级、未执行 `npm audit fix --force`。

`npm audit --omit=dev`：0 个漏洞。全量 audit 仍有 DrizzleKit→旧 esbuild 开发工具链 4 个 moderate 项（同一依赖链），不进入 standalone 发布包；不为修复开发工具而倒退 DrizzleKit 或更换迁移工具。audit 清零不替代官方公告核对。

## 提交与发布候选

- 依赖补丁：`8c15ae20af85e10270341625b7e69b49a3d84628`，仅 package.json / package-lock.json，可单独同步到 V1.1。
- Linux 包构建源：`5fd7f31c37ede0f0a9f077a2837a29bc2350f155`，在补丁上加入必要的验收脚本、生产模式 E2E 和 README 版本更新。
- 业务代码、Auth.js 配置、权限、数据库 schema / 0000–0006 迁移均未改变。没有新增基础设施或运行时环境变量。
- 发布包：`D:/Codex/outputs/travelwise-linux-x64-security-5fd7f31c37ede0f0a9f077a2837a29bc2350f155.tar.gz`，12,990,734 bytes。
- SHA-256：`e16a8f3f61541f0bf7d9aa18b04a934c7a2ec5c79447f16a87cd72e8860f7df6`；Linux `sha256sum -c` 与 Windows `Get-FileHash` 一致，随包有 `.sha256` 和 `.manifest.json`。
- 锁文件 SHA-256：`b4b1fc8076736dda2cb278e1981c9101859ce017a4b4ac9f566cdeab881e5a44`，原生 Linux `npm ci` 前后未漂移。
- 从上述源提交 `git archive` 在独立 Linux 原生目录重新 `npm ci` / build，再复制 standalone 和 static；包内含 RELEASE_MANIFEST.json，不含 `.env`、密钥、测试图片、Windows 二进制、DrizzleKit / esbuild 开发工具。验收在另一个解包副本进行，没有把已运行服务器的缓存打进交付包。

## 实际测试

| 检查 | 环境与结果 |
| --- | --- |
| lint | ESLint 零 warning，PASS |
| typecheck | Next typegen + TypeScript strict，PASS |
| 单元测试 | Vitest 38/38 PASS；没有以 Mock 替代真实数据库或模型验证 |
| PostgreSQL 集成 | PostgreSQL 17.11，25/25 PASS，独立 cluster 的非超级用户 |
| 完整数据库 E2E | Windows standalone / Next 16.4.3 + PostgreSQL 17.11，67 PASS / 5 既有重复截图 SKIP，0 retry |
| Windows production build | PASS |
| Linux native build | Ubuntu 22.04 x64 / glibc 2.35 / Node 24.21.0，最终源提交全新安装和 build PASS |
| Linux standalone Chromium | 最终包校验 / 解包后，桌面 / 移动 16/16 PASS，0 retry，23.4s |
| Linux 原生图片 | 最终包解包副本 sharp 0.35.5 / libvips 8.18.7，PNG、JPEG、WebP、AVIF 编解码与图片优化 PASS；SVG 默认 400、未允许远程 URL 400 |
| 生产依赖审计 | `npm audit --omit=dev`，0 漏洞 |

完整 E2E 保留原有 Phase 1–6 断言，覆盖真实 Auth.js 登录 / 登出、伪造会话拒绝、私人读写及跨来源隔离、CMS 证据 / 规则版本 / 草稿 / 审核 / 发布 / 历史 / 归档、三计算器、积分与收益及私人历史恢复、桌面和移动布局。

新增安全用例从真实登录请求获得有效 Server Action ID，再提交跨来源请求及超过 1MB 的请求。均被拒绝；超限错误内部为 413，Next 生产 RSC 传输返回 500 与 digest，随后公开计算器仍 200、匿名私人接口仍 401。拒绝测试不等同于执行公告 RCE PoC，也不声称做过未授权生产渗透。

Linux 冒烟使用本次专用 PostgreSQL 14.24 夹具库（该 WSL 已有工具版本）；正式 PostgreSQL 17 验收在独立 Windows cluster 完成。两者都不是生产数据库。浏览器为 Windows Chromium，经 loopback 请求真正运行在 Linux 的 Node / sharp / standalone。

### 中途失败与处理边界

两轮开发模式 E2E 均为 64 PASS / 5 SKIP / 1 FAIL：首轮奖励活动点击后未出现预期状态，trace 中没有相应 POST；单 worker 轮攻略提交停留在新建页。首项定向桌面 / 移动各重复三次通过。现有 dev 模式的早期交互时序问题未在本补丁内重构；没有关闭断言或增加 retry。为核验实际发布行为，新增显式 opt-in 的生产 standalone E2E，完整原有矩阵及安全用例 67/67 通过。中断时只跑完部分用例的运行不计入 PASS。

### R2 与备份边界

V1 应用没有 R2 SDK / 对象上传业务路径；R2 由独立 systemd timer 与 bash / PostgreSQL 工具链负责。只读核实备份 service 最近结果 success、timer active，脚本 `bash -n` PASS；脚本 SHA-256 `13e360ac8446866a7cfcd2e260e167735a060b09c3dfb214ebc349a7c8c5b43a`。该链路不加载 Next / React / Zod，本补丁不修改备份配置、计划或脚本。

本次未上传 / 删除 R2 对象，未执行新的线上备份或恢复，未把脚本语法检查冒充真实 R2 往返验证。现有 R2 备份状态与原发布记录不因本次依赖升级变化；上线后的定时备份应继续按原运维流程检查。

## 未来 V1 生产热修复方案（未执行）

以下步骤需要另一次明确部署授权，本轮仅交付可审查方案：

1. 在本地及上传后分别校验随包 `.sha256`，读取包内 `RELEASE_MANIFEST.json`，确认源提交、Next 16.4.3、Linux x64 / glibc、Node 24.21.0。保留原 `f2c85d1` 包及摘要。
2. 确认当前仍是预期旧 release、`travelwise.service` 配置与 `/etc/travelwise/production.env` 可复用、数据库和 R2 定时备份最近成功；检查磁盘能同时容纳新旧包及日志。不要输出环境文件或凭据。
3. 将校验通过的包展开到新目录 `/srv/travelwise/releases/5fd7f31c37ede0f0a9f077a2837a29bc2350f155`，维持现有 root:travelwise 和访问权限。目录已存在时先核验，禁止直接覆盖。包内不含环境文件、密钥或数据库。
4. 复用现有 Node 24.21.0、`/etc/travelwise/production.env`、127.0.0.1:3210、独立 `travelwise` 用户与 `travelwise.service`。不运行 npm install、seed、db:init 或迁移；本补丁没有 schema 变化。不修改 nginx、SSH、Blue Room 或 R2 timer。
5. 在同一文件系统创建指向新 release 的临时软链接，原子替换 `/srv/travelwise/current`，仅重启 `travelwise.service`。保留旧目录。短暂连接中断需要在发布窗口说明。
6. 检查 service active / 无重复重启，loopback 与 HTTPS 首页 / 活动 / 三计算器及静态 CSS / JS 正常，匿名私人 API 401、管理页转登录，安全头存在；Owner 真实登录 / 退出后核对管理页及私人只读页面。检查图片优化和日志。不要为了冒烟在正式数据库创建测试活动或积分记录。
7. 检查资源维持既有 MemoryHigh=448M、MemoryMax=512M 设置下正常（本地测试不代替 VPS 负载验证），Blue Room 健康与原基线一致，下一次 R2 定时备份成功。出现启动或核心流程异常立即采用下述应用回滚。

新增环境变量：无。继续使用既有 DATABASE_URL、TRAVELWISE_DATA_SOURCE=postgres、AUTH_SECRET、ADMIN_EMAIL、ADMIN_PASSWORD_HASH，以及 service 已配置的 HOSTNAME / PORT。R2 凭据继续留在独立备份配置内，不能复制到包或浏览器。无需 Redis、队列、Docker 或新服务；构建在本地 Linux 完成。

## 回滚方案（未执行）

1. 保留失败 release、校验文件与 journald 日志；原子将 current 切回 `/srv/travelwise/releases/f2c85d1a8a86e522085f1ef3e53b240d7b56c212`，仅重启 `travelwise.service`。
2. 复核服务、HTTPS、静态资源、匿名权限与 Owner 登录 / 登出。环境文件不变，未执行 schema 迁移，因此应用回退不要求恢复或覆盖数据库。
3. 不重启 / 改动 Blue Room、nginx、SSH、PostgreSQL 服务或 R2 备份定时器；不删除新旧包和正式数据。
4. 旧包 Next 16.4.0 重新暴露已知漏洞，只能作为紧急短期回退；记录事件并尽快修正后重新前滚。不能将回滚误报为安全修复完成。

## V1.1 同步与停止条件

最终包验收通过后，已把独立依赖提交 cherry-pick 到 `codex/v1.1`，同步提交 `47f1f2cf8d001bff89c68521d451bf9734caf599`，自动合并无冲突。只同步 package.json / package-lock.json，安全验收辅助脚本不进入 V1.1；V1.1 功能也未反向进入生产补丁。

同步后实际 `npm ci`、check（lint / typecheck / 45 unit / 迁移检查）、27 PostgreSQL 17 集成、production build、6 项生产模式 V1.1 管理入口桌面 / 移动 E2E 全部通过。测试通过显式环境变量指向本次独立测试库；没有使用既有开发或正式数据库。截图保存在 V1.1 `test-results/security-sync/`。只更新 README / 进度记录，不改变 V1.1 功能范围。

本轮没有模型请求；45 项单元测试中的 AI adapter Mock 验证仍仅是错误处理测试，不算真实 AI 验收。V1.1-A 维持 PASS；V1.1-B 因真实模型凭据仍 BLOCKED。

## 最终结论

```text
SECURITY_PATCH_GATE=PASS
PRODUCTION_PATCH_READY=YES
V1_REGRESSION=PASS
TRAVELWISE_V1_1_A_GATE=PASS
TRAVELWISE_V1_1_B_GATE=BLOCKED
PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED
```

验证证据摘要：`docs/operations/security-patch-evidence.json`。原始运行日志保存在本 worktree 被忽略的 `.cache/security/`；不提交含会话请求的 trace 或任何凭据。开发模式偶发交互失败、开发工具 audit、R2 未做新增往返及未在 VPS 实测升级的限制已在本报告分别列出。

安全分支保留为独立可审查 worktree；主工作区原有四份未跟踪 Phase 6B 运维文档保留。正式环境仅执行前述只读查验，无修改、无 push、无部署。本轮到此停止，不继续 AI 接入或 V1.1-C。
