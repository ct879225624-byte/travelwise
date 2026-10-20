# Phase 6A 浏览器与界面验收

验收范围：TravelWise 本地隔离 PostgreSQL 数据库、真实 Playwright Chromium。没有连接 Owner 个人数据库或生产服务器。所有新增活动、规则、攻略和证据均显式带有“验收测试”标识。浏览器中的同 URL 多次采集测试引用已收录的浦发官方页面，不把测试条款作为新增正式业务资料。

## 结论与证据

五档宽度 375、390、768、1280、1440px 的 16 个页面/状态共保存 **80 张真实全页截图**，约 10 MB。恢复应用读取又追加 `/me` 的 5 张 390px 区块截图，文件位于同一目录并标记为 `restore-390-*`。每档均验证页面横向宽度、正文标题可见、表单具备可访问名称、筛选提交及键盘能够移动焦点。个人概览、积分批次、活动、待办、决策和收益位于同一个 `/me` 页面，分别检查了对应区块。

不是仅做 DOM 检查：已用图像查看工具查看全部 80 张截图的顶部与尾部拼图，并放大查看 375 首页、375 积分房价、390 个人工作台、1280 优惠组合等代表原图。检查了单列/多列切换、文字换行、表单边界、卡片顺序、导航和页面底部。没有发现修复后仍影响主要操作的视觉截断或横向溢出。长页面中重复的记录卡片采用抽样放大检查，未声称逐像素穷尽审查。

独立定向最终结果：**11 项通过，5 项按设计跳过**。五个跳过项为 mobile project 中重复的五档截图任务：desktop Chromium 已逐一设置全部五档宽度，避免两个 project 同时覆盖同名截图。桌面与 Pixel 7 两个 project 都实际执行 FLOW-A、攻略维护及登录/退出安全检查。首次截图运行发现的两个移动端来源表单失败已修复，375、390 定向重跑 **2/2 通过**。全量回归以 [Phase 6A 总报告](phase-6a-release-readiness.md) 的最终统计为准。

## 截图索引

文件位于 `docs/screenshots/phase6a/`，统一格式为 `{375|390|768|1280|1440}-{名称}.png`。下表链接均是真实生成文件；其余四档使用同名文件前缀。

| 页面/状态 | 路径 | 移动端示例 | 桌面示例 |
| --- | --- | --- | --- |
| 首页 | `/` | [375](screenshots/phase6a/375-home.png) | [1440](screenshots/phase6a/1440-home.png) |
| 发现 | `/discover` | [390](screenshots/phase6a/390-discover.png) | [1280](screenshots/phase6a/1280-discover.png) |
| 活动详情 | `/discover/spdb-jinjiang-2026-stay-reward` | [390](screenshots/phase6a/390-promotion.png) | [1440](screenshots/phase6a/1440-promotion.png) |
| 攻略中心 | `/guides` | [375](screenshots/phase6a/375-guides.png) | [1440](screenshots/phase6a/1440-guides.png) |
| 攻略详情 | `/guides/jinjiang-points-earning-basics` | [375](screenshots/phase6a/375-guide.png) | [1280](screenshots/phase6a/1280-guide.png) |
| 积分房价 | `/calculate/rates` | [375](screenshots/phase6a/375-rates.png) | [1440](screenshots/phase6a/1440-rates.png) |
| 优惠组合 | `/calculate/offers` | [390](screenshots/phase6a/390-offers.png) | [1280](screenshots/phase6a/1280-offers.png) |
| 活动回报 | `/calculate/rewards` | [375](screenshots/phase6a/375-rewards.png) | [1440](screenshots/phase6a/1440-rewards.png) |
| 全部个人区块 | `/me` | [390](screenshots/phase6a/390-personal.png) | [1440](screenshots/phase6a/1440-personal.png) |
| 后台概览 | `/admin` | [375](screenshots/phase6a/375-admin.png) | [1440](screenshots/phase6a/1440-admin.png) |
| 活动表单 | `/admin/promotions/new` | [390](screenshots/phase6a/390-admin-promotion.png) | [1440](screenshots/phase6a/1440-admin-promotion.png) |
| 来源证据 | `/admin/evidence` | [375](screenshots/phase6a/375-admin-evidence.png) | [1280](screenshots/phase6a/1280-admin-evidence.png) |
| 规则版本 | `/admin/rules` | [390](screenshots/phase6a/390-admin-rules.png) | [1440](screenshots/phase6a/1440-admin-rules.png) |
| 攻略表单 | `/admin/guides/new` | [375](screenshots/phase6a/375-admin-guide.png) | [1280](screenshots/phase6a/1280-admin-guide.png) |
| 搜索空态 | `/discover?q=phase6a-no-such-content` | [390](screenshots/phase6a/390-empty.png) | [1440](screenshots/phase6a/1440-empty.png) |
| 404 | `/phase6a-no-such-page` | [375](screenshots/phase6a/375-not-found.png) | [1440](screenshots/phase6a/1440-not-found.png) |

## 实际操作覆盖

`tests/e2e/phase6a.spec.ts` 通过真实管理员表单完成以下闭环，没有用直接数据库写入代替后台维护：

1. 创建 V1 规则草稿；尝试无来源发布，出现明确错误；创建活动草稿并关联主要规则，公开 URL 不泄露草稿。
2. 无活动来源时发布被拒绝；用可读名称下拉选择活动和规则添加来源。复核为 `reverify` 后，原采集时间和正文仍保留，审计记录前后状态。
3. 发布规则、提交活动审核、审核发布；首页找到活动，发现页同时按关键词、生命周期及核实状态筛选；详情保留“待核实”，未自动成为“官方已核实”。
4. 从原规则进入修订，验证旧条款、时区日期已经回填；生成 V2。对**完全相同的官方来源 URL**再采集 V2 证据、发布 V2、关联活动，V1 与 V2 历史均保留。
5. 归档活动后公开详情不再显示该活动，后台显示归档状态，审计含规则发布、来源复核及活动归档。
6. 新建攻略、再次编辑正文、发布并查看持久化结果；重复 Slug 显示明确错误，保留用户原输入。
7. 登录后的真实 Cookie 为 HttpOnly、SameSite=Lax；私人接口 `no-store`，真实响应包含 nosniff、DENY 与 CSP。退出后 Cookie 清除、私人接口返回 401。

## 本轮发现和修复

| 问题 | 严重性 | 处理与验证 |
| --- | --- | --- |
| 后台无法给新活动选择主要规则、无法给规则版本关联来源或发布规则 | P1 | 增加按名称/版本选择与带来源发布，FLOW-A 桌面和手机通过；正式活动拒绝关联 DEMO 规则 |
| 修订规则没有回填旧条款、日期和适用条件 | P1 | 加载最新版本，规则标识只读，新版本保留旧版本；浏览器验证 V1/V2 |
| datetime-local 按服务器时区解析、UTC 回填，换到 Linux UTC 会偏移 | P1 | 按记录声明的 IANA 时区解析/回填；单元测试覆盖上海、纽约及夏令时不存在的时间，浏览器回填相同时间 |
| 保存/发布失败进入通用错误页，无法知道来源缺失或重复 Slug | P2 | 表单内安全错误提示、保存反馈、提交期间禁用，失败保留输入；真实错误回归通过 |
| 旧来源不能标为需复核 | P2 | 来源记录内复核状态与最新核实时间；保留原 URL、摘录、采集时间和规则绑定，状态/时间前后值入审计；提醒人工复核父活动和规则 |
| 375/390 来源表单被长规则选项撑宽至 498px | P2 | 控件限制宽度与最小宽度；两档各 16 页定向重跑通过 |
| 编辑 DEMO 活动/攻略会丢失 DEMO 标记 | P1 | 表单保留既有 DEMO 标记，不把示例内容转换为正式资料 |

来源的原文/网址更正使用新增采集记录，既有记录可标记需复核。此次没有实现删除证据或把旧采集从 V1 移到 V2。来源复核不会自动推断个人资格、积分有效期或优惠叠加。

## 已知 P2/P3 与验收边界

- P2：部分公开页面使用共用 `SectionHeading` 的 h2 作为页面首标题，没有独立 h1；需要后续完善标题层级。
- P2：已有公开活动/攻略编辑保存后会保留发布状态并即时更新。当前“保存草稿”文案容易误解；版本可追溯，但 V1 没有强制“每次修订重新审核”制度。若发布前改为“保存修改”，应与总报告记录保持一致。
- P3：后台部分状态直接显示内部英文枚举；来源新增部分控件依靠占位文字与可访问名称，仍可增加始终可见的字段说明。
- P3：部分旧首页文案仍称计算是后续入口、页脚称基础预览，与已经可用的三种计算器存在措辞差异。
- 已检查原生表单标签、基本 Tab 焦点移动、主导航、错误提示语义和五档布局；**没有**进行完整 WCAG 审计、屏幕阅读器全流程、每个控件的触控尺寸/对比度量测或 iOS Safari/Firefox 验收。Playwright 的手机项目是 Chromium 设备模拟，不能替代真机兼容性测试。
- 原截图来自开发模式，可能包含 Next.js 开发指示器；它不是产品功能。固定底部导航在全页截图中出现在采集时的视口位置，实际滚动仍可访问后续内容。
- 404、搜索无结果和个人空数据界面已图像检查；提交失败的真实状态通过浏览器断言。没有以破坏真实数据库的方式制造 500 页面。
- 初次图像审查中的个人区块是隔离数据库的真实空态。全量 PostgreSQL E2E 会写入积分/活动/待办/历史/收益并重生截图；填充数据的图像补充审查结果另记于本文件末尾。
- 本地 HTTP 的 Session Cookie 没有 Secure，符合本地协议。生产 HTTPS 的 Secure Cookie、HSTS、域名和代理配置须在 Owner 授权上线后另行验证，此次没有声称已经验证。

上述边界不影响已经真实执行的 V1 主要闭环；它们也不代表生产浏览器和基础设施已经验收。

## 填充数据的补充图像审查

全量 PostgreSQL E2E 后，已再次实际查看 390px、1440px 个人工作台原图：界面包含会员等级、期初批次、奖励到账批次、积分流水核对、收藏/已到账活动、待办、实际兑现收益以及三类保存/重算历史。金额、积分、来源、日期和长记录名可换行展示；手机采用单列、桌面采用双列，没有发现新增可见溢出。攻击回归写入的 `<img ...>` 名称显示为文字，没有执行为图像或脚本。截图数据属于测试 Owner，不是真实个人资产。示例画面中的余额 72 分、累计到账 8,122 分、现金节省 ¥160 与该轮隔离数据相符，不是网站硬编码数值；下一轮回归追加测试记录后这些合计会改变。

全量回归还暴露了测试同步问题：规则发布前后都在 `/admin/rules`，仅等待相同 URL 会在服务器提交之前立即满足。测试已对 V1/V2 分别等待对应规则行显示 `published` 且发布按钮消失，再前往活动编辑页；后续仍要求下拉中的版本状态为 `published` 和公开详情显示 V2，未用 draft 绕过。此修正只改变等待实际完成的条件，没有修改业务期望或删除断言。修正后将桌面和手机 FLOW-A 各重复执行两次，**4/4 通过（56.8 秒）**。
