# TravelWise Content Operations 03：首批锦江荟真实内容发布

执行日期：2026-10-29（Asia/Hong_Kong）  
范围：仅锦江荟首批 4 条 READY 内容，最多 3 个官方雷达来源。  
边界：未开发 V1.2，未接入 AI API，未修改 Blue Room、服务器基础设施或生产应用代码，未扩展其他会员集团。

## 最终状态

```text
CONTENT_PRODUCTION_IMPORT=PASS
CONTENT_PUBLISHED_COUNT=4
CONTENT_HELD_COUNT=8
RADAR_ENABLED_COUNT=1
RADAR_FIRST_CHECK=PASS
CALCULATOR_RULE_LINKAGE=PASS
PERSONAL_OPPORTUNITY=PASS
OFFSITE_BACKUP=PASS
BLUE_ROOM_HEALTH=PASS
```

`CONTENT_PUBLISHED_COUNT=4` 按本轮 4 个 READY 内容单元计数：两篇长期规则指南和两项活动。数据库同时建立了 4 个已发布 `rule_versions`，用于计算器和机会引擎引用。`CONTENT_HELD_COUNT=8` 包含 Content Operations 02 的 5 条 NEEDS_REVIEW 和 3 条 REJECT；这些内容没有公开状态。

## 生产前核验

- TravelWise 首页、发现页、管理入口均返回 HTTP 200。
- Blue Room 登录页返回 HTTP 200，`blue-room.service` 为 active。
- `travelwise.service`、`travelwise-db-backup.timer`、`travelwise-radar.timer` 均为 active。
- 生产数据库在发布前的内容计数为：规则 0、活动 0、证据 0、雷达来源 0；程序 1。个人 Owner 记录保留。
- 发布前完成生产 PostgreSQL 备份并上传 R2；发布后的最终备份为 `travelwise-prod-20261029T092506Z.dump`，R2 四个对象均返回 `TRAVELWISE_R2_OBJECT=PASS`，dump SHA-256 为 `9f65e464bd04a7c4f805d1a2ffb44e4e432b534dba719061e4d5f8cea0e19137`。
- 使用发布前备份 `travelwise-prod-20261029T083845Z.dump` 恢复临时库，在事务中执行同一批导入语句；事务内看到 2 项活动插入和 4 条证据插入后回滚，临时库随后删除，未写入该快照。
- 从最终备份恢复 `travelwise_ops03_isolated` 隔离库，核对已发布规则 4、指南 2、活动 2、关联活动 2、个人钱包 0、积分批次 0；重复活动插入使用 slug 冲突保护并在事务中回滚，随后删除隔离库。

## 已发布内容

| 内容 | 类型 | 状态 | 有效期/时间边界 | 官方证据 URL | 核验日期 | 发布理由与风险 |
|---|---|---|---|---|---|---|
| 锦江荟会员等级与保级规则 | 长期规则 + 指南 | READY / published / official_verified | 会员资格自升级、保级或降级之日起 12 个月；锦江荟没有公布当前业务规则的单独生效日期，TravelWise 规则版本从 2026-10-29 起可引用，`sourceEffectiveDate=unknown` | [会员政策 H5](https://h5.bestwehotel.com/view/H52025011407) | 2026-10-29 | 普卡、银卡、金卡、白金卡及银/金/白金保级门槛均有当前官方原文。普卡账户收回边界与服务协议的差异保留在正文提示中，不作统一推断。 |
| 锦江荟积分获取、兑换与有效期 | 长期规则 + 指南 | READY / published / official_verified | 积分自获取日起至次年年底；每年 12 月 31 日 24:00 开始清理。酒店完整等级倍数、统一人民币积分估值和统一兑换比例保持未知 | [会员政策 H5](https://h5.bestwehotel.com/view/H52025011407)、[App 服务协议](https://h5.bestwehotel.com/view/f42D5E7717) | 2026-10-29 | 官方页面同时支持实付金额×适用等级倍数并截取整数、本人官方渠道预订入住、兑换类别和有效期。未知倍率与估值没有写入数值。 |
| 锦江荟会员折上折 | 活动 + 叠加规则 | READY / published / official_verified / active | 2026-07-01 00:00 起覆盖活动品牌酒店；未公布固定截止日，活动可按运营安排调整 | [会员折上折规则](https://h5.bestwehotel.com/view/H52026051204) | 2026-10-29 | 仅发布条件化规则：个人四级会员、官方 App/小程序或直销异业合作、带标签预付价房型。保留积分累积、延迟退房、早餐等允许关系和多倍积分价、疯狂星期五、团购、预售、券类、现付价、身份价等排除项；`stacking=unknown`，没有写成所有房价无条件叠加。 |
| 锦江荟新店加赠 300 积分 | 活动 + 奖励规则 | READY / published / official_verified / active | 报名及入住日期 2026-01-13 至 2026-12-31；当前核验日仍在窗口内 | [新店活动规则](https://h5.bestwehotel.com/view/H52025052506) | 2026-10-29 | 保留先报名、App/小程序官方渠道、会员本人入住、最多 20 次、每次 300 积分、离店后 48 小时到账、时租房和零元支付订单排除、参与酒店/品牌以活动页为准，以及可与其他积分加赠活动叠加。新店 92 折作为独立产品记录在备注，未与积分奖励合并。 |

所有四项内容均为 `is_demo=false`，公开活动 `qualification=unknown` 或 `stacking=unknown` 的地方在页面显示“待确认”，不会把未知资格转成可参加结论。

## 未公开内容

Content Operations 02 的 5 条 NEEDS_REVIEW 和 3 条 REJECT 均未导入公开状态：

- NEEDS_REVIEW：双十一惠游季、酒店住宿完整积分倍数、统一积分人民币估值/兑换比例、会员折上折具体门店/房型清单、普卡账户收回边界。
- REJECT：已结束历史活动、失效或不可稳定访问的来源、与当前规则相互矛盾且无法通过最新官方页面解决的草稿。

双十一惠游季的公开新闻窗口为 2026-10-16 至 2026-11-11，但券领取、库存、具体酒店、券有效期和叠加关系仍缺少交易页证据，本轮没有发布。

## CMS 数据和幂等导入

生产写入使用现有 CMS 数据结构和审核语义，写入 `guides`、`guide_versions`、`promotions`、`promotion_versions`、`rules`、`rule_versions`、`evidence`、关联表和 `audit_logs`；没有执行迁移或覆盖个人数据。Owner 审核身份记录为生产配置中的管理员邮箱。

幂等键与重复控制如下：

- 规则以 `program_id + code`，规则版本以 `rule_id + version`。
- 活动以 `slug`，活动版本以 `promotion_id + version`。
- 证据以 `source_url + scope` 做重复检测，关联表使用现有唯一约束。
- 所有公开内容检查 `is_demo=false`、官方来源、`official_verified` 和已发布状态。

生产发布后的数据库核对结果：公开指南 2、公开活动 2、未核实公开活动 0、公开 DEMO 0、公开 DEMO 指南 0。个人数据隔离核对为 Owner 1、钱包 0、积分批次 0、积分流水 0。

## 雷达首次启用

本轮登记 3 个来源，按渐进方式只启用最稳定的会员政策 H5：

| 来源 | URL | 状态 | 频率 | 首次检查结果 | 变更和误报控制 |
|---|---|---|---:|---|---|
| 锦江荟会员计划 H5 | https://h5.bestwehotel.com/view/H52025011407 | enabled | 24 小时 | `unchanged`，建立内容基线，无新事件 | 记录正文指纹、ETag/Last-Modified；仅把指纹变化送入审核收件箱，不自动发布 |
| 锦江荟 App 服务协议 | https://h5.bestwehotel.com/view/f42D5E7717 | disabled | 168 小时 | 未运行 | 公开协议文本变化后人工逐段核对；需登录的 App/小程序页面不自动访问 |
| WeHotel 官方新闻 API 列表 | https://www.wehotelglobal.com/api/newsPageInterfaces/getNewList?versionId=1&page=1 | disabled | 12 小时 | 未运行 | 后续只记录 `consultId`、发布时间和内容指纹，新 ID 拉详情；库存、资格和券面继续人工确认 |

三个页面均公开访问；H5 的 `robots.txt` 返回 404，不作为授权依据。当前仅访问公开页面，未绕过登录、验证码或反爬。雷达服务首检产生 1 次 `unchanged` 运行、0 条雷达事件；全部检测结果仍只能进入审核流程。

## 计算器和个人机会验收

- 四个已发布规则版本均有官方证据关联；会员和积分规则可以被计算器上下文引用。
- 酒店住宿等级倍数、积分估值和统一兑换比例在 `structured_content` 中保持空值。计算器在缺少这些数值时显示“未知/无法计算”，不补零、不猜测。
- 会员折上折的允许关系和排除关系写入活动备注；页面默认 `stacking=unknown`，叠加模拟需要逐项核实或明确标记为假设。
- 新店活动规则已关联 `usesLimit=20`、报名要求、官方渠道和活动截止日；参与酒店/品牌未知，因此机会引擎不会输出无条件可参加。条件不足时返回“信息不足”或“规则待核实”。
- `npm test`：12 个测试文件、54 个测试通过；`npm run test:db`：6 个集成测试文件、40 个测试通过。
- 桌面端和移动端公开路径均通过 HTTPS 返回 200：发现页、两项活动详情、攻略页和两篇指南详情；发布页显示条件、来源和时间边界。

## 审计与后续

本轮记录了 4 条内容发布审计、4 条规则版本发布审计和 1 条雷达启用审计。发布后备份已再次上传 R2 并校验。下一步只需由 Owner 复核长期规则的业务生效日期、普卡账户收回边界、活动参与酒店/房型清单和 App 交易页条件；确认前不扩展更多雷达来源，也不发布本报告列出的待审内容。
