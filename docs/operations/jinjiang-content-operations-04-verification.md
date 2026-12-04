# TravelWise Content Operations 04：双十一核验、雷达运行复核与业务链路检查

核验日期：2026-10-29（Asia/Hong_Kong）  
范围：锦江荟双十一公开活动、已启用的首个雷达来源、已发布 4 条内容的只读端到端检查。  
生产边界：没有新内容导入，没有更新待审核活动，没有启用另外两个雷达来源，没有修改生产应用代码、数据库结构或 Blue Room。

## 结论

```text
DOUBLE_ELEVEN_STATUS=NEEDS_REVIEW
DOUBLE_ELEVEN_PUBLISH=NO
RADAR_RUNTIME=PASS_WITH_HISTORICAL_FAILURE_RECORDED
RADAR_ENABLED_COUNT=1
RADAR_TIMER_COUNT=1
RADAR_CURRENT_FAILURES=0
E2E_BUSINESS_CHECK=PARTIAL
PRODUCTION_CONTENT_WRITE=NO
```

双十一活动保留为 NEEDS_REVIEW。官方新闻稿可以证明活动存在、活动总窗口和宣传内容，不能证明每一种券或商品的报名条件、库存、具体使用期限、适用房型和叠加关系。没有把宣传文案转成确定优惠规则。

## 双十一活动核验清单

### 官方证据

| 证据 | 结果 | 核验时间 | 说明 |
|---|---|---|---|
| [WeHotel 官方新闻 API 列表](https://www.wehotelglobal.com/api/newsPageInterfaces/getNewList?versionId=1&page=1) | HTTP 200，`consultId=1177` 位于 `topNews`，`isRelease=1`，发布时间 2026-10-27 | 2026-10-29 | 列表只证明新闻已发布，不提供交易级条件 |
| [WeHotel 官方新闻 API 详情 1177](https://www.wehotelglobal.com/api/newsPageInterfaces/getNewDetails?consultId=1177) | HTTP 200，正文长度 4419 bytes，核验响应 SHA-256 `2efe4869282dbc5c1c7cb6e84bbd23d679d6892eaceee8a593694cb38d5b446d` | 2026-10-29 | 原文正文是公开宣传稿，没有券库存或用户资格接口 |
| [锦江荟服务协议](https://h5.bestwehotel.com/view/f42D5E7717) | HTTP 200 | 2026-10-29 | 只能补充官方渠道、本人预订入住和优惠抵扣金额不计积分等通用边界，不能替代双十一商品页 |

### 字段级核验

| 字段 | 官方当前可确认内容 | 状态 | 处理决定 |
|---|---|---|---|
| 活动总窗口 | 2026-10-16 至 2026-11-11；新闻发布时间 2026-10-27 | **已确认** | 保留为活动发现事实；当前日期 2026-10-29 仍在总窗口内 |
| 报名 | 新闻稿没有“必须报名”或报名入口；没有公开双十一专属报名页证据 | **未知** | 不写入 `enrollmentRequired=true`，不生成报名待办 |
| 官方入口 | 新闻结尾建议打开锦江荟 App/小程序；没有说明每个商品的购买入口、会员中心路径或是否需要登录 | **部分确认** | 只记录 App/小程序为官方发现入口，商品级渠道仍未知 |
| 双晚通兑券 | 196 元/2 晚起，覆盖锦江旗下全国近万家精品优选、舒适智选等酒店主力及高端房型；宣传称“不约可退、过期自动退” | **宣传层已确认，交易条件未知** | 不发布为固定券规则；券使用截止日、券面库存、酒店清单、排除日期和取消细则保持未知 |
| 住宿联名套餐 | 《剧院魅影》门票加住宿联名，公开点名上海锦江饭店、上海新锦江大酒店、上海静安昆仑大酒店、上海扬子江丽笙精选酒店等 12 家酒店 | **部分确认** | 记录已点名酒店和“等 12 家”；完整 12 家、套餐价格、观演日期、房型和库存未知 |
| 提前订/连住 | 新闻称提前预订低至 9 折、连住 92 折 | **宣传层已确认** | 不推断成所有酒店、房型、日期都可用；具体折扣仍以订单页为准 |
| 旅游券 | 锦江旅游“会员最高可领取 4000 元优惠券” | **宣传层已确认，奖励条件未知** | 不写入固定券金额或资格；领取门槛、券包组成、有效期、库存和目的地未知 |
| 锦食惠 | 8.8 折优惠券免费领，部分商品限时 1 元起秒杀 | **宣传层已确认，商品规则未知** | 不写入统一折扣或可叠加规则；商品、门槛、配送和券有效期未知 |
| 住宿入住条件 | 双十一新闻没有给出本人入住、入住日期、预付/现付、取消或房晚计算条件 | **未知** | 不创建积分奖励或入住资格规则 |
| 叠加限制 | 新闻没有说明双晚券、提前订、连住、会员折上折、积分累积、其他券之间的关系 | **未知** | `stacking=unknown`；不输出“可叠加”或“不可叠加” |
| 奖励类型 | 公开稿包含券、住宿套餐、折扣和秒杀价格，没有固定积分奖励 | **部分确认** | 不将宣传价格折算成积分或现金收益；活动回报计算器只允许用户手工输入已核实券面 |
| 过期/结束 | 总活动窗口至 2026-11-11；各商品券和套餐的使用截止日期没有公布 | **部分确认** | 只可提醒总活动窗口；不为具体商品生成确定截止提醒 |

### 当前决定

**双十一惠游季：NEEDS_REVIEW，暂不发布。**  
需要 Owner 从 App/小程序实际商品页补齐：商品入口、是否报名、会员/非会员资格、券面和库存、使用日期、适用酒店和房型、取消退款、叠加关系、购买后有效期。补齐前只保留官方新闻证据和“宣传信息”标签。

补充边界：新闻稿可以作为活动发现来源，不能替代订单页。新闻稿中的“近万家”“最高 4000 元”“低至 9 折”“1 元起”等均属于带有“起/最高/主力”等限定词的宣传表达，不转成全量可用数值。

## 新店活动的补充证据

[新店·新程入住加赠 300 积分 H5](https://h5.bestwehotel.com/view/H52025052506) 的公开文本比 Content Operations 03 记录更完整，补充确认：

- 报名路径为锦江荟 App/小程序：首页 > 新店惊喜 > 住新店，加赠 300 积分。
- 报名日期和住宿日期均为 2026-01-13 至 2026-12-31。
- 仅限会员本人通过 App/小程序预订并本人入住；除时租房外的房型和房价参加；无实付金额订单不参加。
- 每位会员最多 20 次，每次额外 300 积分，通常在离店后 48 小时内到账。
- 可与其他积分加赠活动叠加赚取。
- 参与门店为锦江酒店旗下 12 个月内新开业门店，具体以报名页面为准；公开页面列出品牌范围，包括丽芮、暻阁、锦江都城、维也纳国际、丽柏、枫渡、原拓、舒与、ZMAX、缤跃、憬黎、云居、荟语、维也纳好眠、维纳斯国际、维纳斯皇家、希岸 DELUXE、喆啡·锐品、麗枫、希岸、喆啡、凯里亚德、丽怡、康铂、维也纳、潮漫、欧暇·地中海、亦岚、维也纳智好、非繁城品、锦江之星、白玉兰、IU、7天、派、维也纳3好等。
- 产品 2“新店折扣 92 折”仍是独立产品：不支持电子代金券、体验券，不与其他优惠同享；房型和取消规则以酒店详情页为准。

这部分是已发布内容的证据复核，不重复导入，也不改变已发布状态。

## 首个雷达来源运行状态

### 配置和调度

- 生产只有 1 个 `travelwise-radar.timer`，没有重复创建任务。
- timer 配置为 `OnUnitActiveSec=6h`，本次核验时 `Next=2026-10-29 23:04:53 HKT`，`LastTrigger=2026-10-29 15:12:07 HKT`。
- runner service 为 `Type=oneshot`，`TimeoutStartSec=180s`，执行完成后无常驻进程。
- 生产来源仍为 3 条，其中只有会员政策 H5 为 `enabled=true`、`frequency_hours=24`；App 服务协议和 WeHotel 新闻 API 仍为 disabled。
- 最近一次启用来源检查为 2026-10-29 17:04:53–17:04:55 HKT，结果 `unchanged`，建立基线，无 radar event。

### 日志、去重和失败

启用来源之后，数据库记录为：

| 项目 | 结果 |
|---|---|
| `monitor_runs` | 1 次 `unchanged`，无 `error`、`blocked` 或 `changed` |
| `radar_events` | 0 条 |
| 来源 fingerprint | 已保存 `97c8e983cdb9edaf75112e09e24f9819d18f0e8e71736fa04b6e9239308b67d8` |
| 重复任务 | 1 个 timer、1 个 oneshot service、0 个重复 source |
| 来源去重 | 由 source fingerprint 和已存在版本控制；同一基线没有生成事件 |

系统日志中有 1 次历史失败：2026-10-27 21:08 HKT，runner 因 `travelwise` 数据库用户当时没有 `monitor_sources` 表权限退出；随后 21:09 起 scheduler 连续成功退出。该失败发生在来源启用前，启用来源后的执行没有再次出现权限、网络或数据库错误。当前 timer `Result=success`、service `ExecMainStatus=0`、`NRestarts=0`。

### 资源占用和长期运行判断

- 最近一次 service 从启动到结束约 22 秒，systemd 记录 CPU 使用约 0.354 秒，明显低于 180 秒超时。
- `oneshot` 完成后没有常驻 Node 进程；timer 只负责每 6 小时唤起任务。
- systemd service 使用 `NoNewPrivileges`、`PrivateTmp`、`ProtectSystem=strict`、`ProtectHome`、地址族限制和 180 秒超时。
- service 没有记录 cgroup `MemoryPeak`，因此本轮不声称有精确峰值内存；没有发现内存持续增长或并行进程。

判断：当前单源配置可以继续低频运行；保持现状，不新增 timer，不启用另外两个来源。历史权限失败应保留在运维记录中，后续只需在监控告警中关注 `monitor_runs.status in ('error','blocked')` 和 systemd service 非 0 退出。

## 已发布内容端到端检查

### 公开页面与详情

- `/discover` HTTP 200，页面同时显示“会员折上折”和“新店加赠 300 积分”。
- `/discover/jinjiang-member-stack-discount-2026` HTTP 200，页面显示来源和参与条件。
- `/discover/jinjiang-new-store-300-points-2026` HTTP 200，页面显示来源和报名/入住条件。
- `/guides/jinjiang-membership-policy-20261029`、`/guides/jinjiang-points-policy-20261029` 均 HTTP 200。

### 规则引用和计算器

- `/calculate/context?promotion=jinjiang-member-stack-discount-2026` HTTP 200，返回 `ruleVersion=1`、`ruleApplicability.status=usable`。
- `/calculate/context?promotion=jinjiang-new-store-300-points-2026` HTTP 200，返回 `ruleVersion=1`、`ruleApplicability.status=usable`。
- `/calculate` HTTP 200；两个活动的计算器上下文均能加载。
- 缺少酒店住宿积分倍数、统一积分估值或券面交易条件时，页面保留“未知/信息不足”，没有填补数值。

### 资格判断与站内提醒

- 规则版本和证据关联可用，活动的资格结构仍保留 `complete=false`；因此参与酒店、报名事实和账号条件不足时，机会判断应返回“信息不足”或“规则待核实”。
- 生产数据库当前 `wallets=0`、`actions=0`、`opportunity_profiles=0`、`personal_reminders=0`、`action_tasks=0`。没有 Owner 登录会话，本轮没有伪造个人会员资料或提醒写入。
- `/me` 和 `/me/records` 在无 Owner 会话时返回登录重定向，这是预期的个人数据隔离行为。站内提醒生成函数的代码路径在既有集成测试中覆盖，但本轮没有用真实 Owner 会话制造或改变提醒。

端到端结果：公开发现、详情、规则引用和计算器链路通过；个人资格和提醒链路的只读边界通过，真实 Owner 会话部分未执行，因此总体记为 `E2E_BUSINESS_CHECK=PARTIAL`。

## 后续建议

1. Owner 从 App/小程序逐项补齐双十一商品页证据，再决定是否建立独立活动版本；在此之前不发布双十一宣传稿。
2. 继续保留单一会员政策 H5 雷达，按 24 小时 source 频率和 6 小时 scheduler 运行；连续 3 次稳定后再评估是否把协议页加入 disabled 队列的人工复核流程，不自动启用。
3. 对新闻 API 只记录新 `consultId` 和正文 hash，不把列表排序、浏览量、图片变化当作活动变化。
4. 下一轮若要验收个人提醒，应由 Owner 在真实登录会话中打开 `/me`，使用已登记的会员/活动事实核对提醒内容；本轮不写入个人数据。
