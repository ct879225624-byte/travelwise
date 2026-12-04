# TravelWise Owner Live Acceptance 01：真实个人数据验收

核验日期：2026-10-29（Asia/Hong_Kong）  
状态：`PARTIAL_BLOCKED_OWNER_SESSION`  
范围：生产只读预检、Owner 真实浏览器验收准备和可验证链路检查。  
个人数据边界：Codex 未写入生产个人数据，未使用或索取密码、Cookie、Session Token。

## 当前结果

```text
PRODUCTION_PREFLIGHT=PASS
PUBLISHED_CONTENT_STATE=PASS
RADAR_CONTINUOUS_CHECK=PASS
OWNER_BROWSER_SESSION=BLOCKED_OFFLINE_DEVICE
PERSONAL_DATA_WRITE_BY_CODEX=NO
OWNER_WALLET_ENTRY=NOT_VERIFIED
PERSONAL_OPPORTUNITY_LIVE=NOT_VERIFIED
CALCULATOR_SAVE_LIVE=NOT_VERIFIED
REMINDER_LIVE=NOT_VERIFIED
DATA_ISOLATION_READ_CHECK=PASS
DOUBLE_ELEVEN=NEEDS_REVIEW
```

## 生产只读预检

- TravelWise 首页、发现页、攻略页和计算器均 HTTP 200。
- 生产公开内容为 2 项活动、2 篇指南、4 个已发布官方规则版本。
- 生产个人状态：Owner 1；钱包 0；积分批次 0；积分流水 0；保存方案 0；个人提醒 0；机会档案 0；活动参与记录 0。
- Blue Room、TravelWise 和雷达 timer 均 active；本轮没有修改 Blue Room。
- 双十一活动仍保持 NEEDS_REVIEW，没有发布或导入。

## Owner 浏览器会话状态

远程桌面设备 `slag` 当前离线，最后在线超过 214 小时。没有可用的 Owner 浏览器会话，因此本轮无法替代 Owner 登录或完成个人数据操作。生产应用没有接受任何由 Codex 发起的个人数据写入请求。

Owner 需要在自己的真实浏览器完成以下流程：

1. 打开 `https://travelwise.slag888.top`，登录 Owner 账号。
2. 在会员钱包填写愿意保存的真实锦江荟等级、积分余额和权益；可以只填写等级，也可以跳过不愿保存的字段。
3. 打开“会员折上折”和“新店加赠 300 积分”详情，记录资格状态、推荐原因、未知条件和行动建议。
4. 在计算器中输入真实酒店报价。积分估值未知时留空，或只填写 Owner 已确认的数值，然后保存计算方案。
5. 进入“我的/提醒”，查看是否生成提醒；只有存在真实截止日期或积分到期日时，才操作“已读”或“稍后”。
6. 返回结果时只报告成功、失败、未验证和缺少的数据，不发送密码、Cookie 或 Session Token。

## 已完成的自动与公开链路检查

### 发现页和详情

- `/discover` HTTP 200，可以看到“会员折上折”和“新店加赠 300 积分”。
- 两项活动详情 HTTP 200，页面显示来源、参与条件和未知资格状态。
- 两篇已发布指南详情 HTTP 200。

### 规则引用和计算器上下文

- 会员折上折活动的 `/calculate/context` 返回规则版本 1，`ruleApplicability.status=usable`。
- 新店加赠 300 积分活动的 `/calculate/context` 返回规则版本 1，`ruleApplicability.status=usable`。
- `/calculate` HTTP 200；未知的住宿积分倍数、积分估值和交易级优惠条件没有被填补。
- 既有自动测试已验证资格未知时返回信息不足或规则待核实；本轮没有把测试数据写入生产。

### 个人权限隔离

- 无 Owner 会话访问 `/me` 和 `/me/records` 会进入登录流程，符合个人数据保护边界。
- 生产个人数据表在预检前后没有写入：钱包、积分、保存方案、提醒、机会档案、活动参与和待办均为 0。

## 雷达连续调度

- 只有 1 个 `travelwise-radar.timer`，没有重复任务。
- timer 每 6 小时调度；首个来源自身频率为 24 小时。
- 2026-10-29 最近一次 service 执行成功，退出状态 0，`NRestarts=0`，记录 1 次 `unchanged` 基线，没有 radar event。
- 当前没有 `error` 或 `blocked` 的监控运行。
- 历史上 2026-10-27 曾出现一次 `monitor_sources` 权限失败；之后 scheduler 连续成功运行，启用来源后的执行没有复现。
- 另外两个来源保持 disabled，没有重新创建 timer 或 source。

## 双十一待确认问题

双十一活动继续保持 NEEDS_REVIEW。Owner 需要从锦江荟 App/小程序商品页或官方客服确认：

- 是否必须报名，报名入口和报名截止时间。
- 双晚通兑券的实际券面、库存、适用酒店/房型、入住日期、使用截止日和取消退款规则。
- 提前订 9 折、连住 92 折的适用酒店、房型、日期和是否与会员折上折或其他券同享。
- 旅游最高 4000 元优惠券的领取门槛、券包组成、有效期和库存。
- 锦食惠 8.8 折券和 1 元起秒杀的商品范围、门槛、配送和券有效期。
- 会员等级差异、是否需要本人入住、积分累积关系和所有叠加/排除规则。

## 优先使用问题

1. Owner 首次登录后的会员钱包入口需要保持清晰，等级、积分和权益应能分别保存，未知字段应继续允许留空。
2. 活动详情应在资格未知时直接突出“需要补充的信息”和下一步，避免用户把宣传价格理解成确定可用优惠。
3. 计算器保存方案前应继续显示积分估值、活动资格和报价来源缺失项，避免保存后产生无依据的收益结论。
4. 提醒只应使用真实规则日期；没有日期时显示待确认，不创建虚构截止提醒。
5. Owner 完成真实操作后，需要再次只读核对 Owner 范围内的钱包、方案和提醒记录，确认没有跨 Owner 读取。

## 停止条件

本轮没有生产个人数据写入，没有发布内容，没有启用其他雷达，没有部署或修改代码。待 Owner 在真实浏览器完成操作并返回结果后，才能补齐个人资格、计算器保存和提醒的实际体验结论。
