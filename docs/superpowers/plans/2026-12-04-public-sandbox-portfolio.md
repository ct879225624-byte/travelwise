# 访客试用沙盒 + 案例页 + 使用统计 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让陌生人无需注册即可在 travelwise 上进入 24 小时临时沙盒试用比价/积分/计算器，配案例页和匿名漏斗统计。

**Architecture:** `owners` 增加 `kind`/`expires_at`，访客是 `kind='guest'` 的 owner，由 HMAC 签名 Cookie 识别；`requireOwner()` 返回 Owner 或访客，读操作沿用现有 `owner_id` 隔离；写入口统一在 `ownerApi()` 处默认拒绝访客，只对白名单路由放行。示例数据通过真实 service 生成（用 AsyncLocalStorage 临时指定当前 owner），清理脚本按依赖顺序显式删除过期访客。统计用自建 `analytics_events` 表 + `/admin/analytics`。

**Tech Stack:** Next.js 16.4.3 App Router、React 19.3、PostgreSQL 17 + Drizzle 0.45 / drizzle-kit 0.31、Auth.js v5（仅管理员）、Zod 4、Vitest、Playwright。

**Spec:** `docs/superpowers/specs/2026-12-04-public-sandbox-portfolio-design.md`

## Global Constraints

- 不新增 npm 依赖；只用 Node 内置 `node:crypto`、`node:async_hooks`。
- 迁移只增量：加列/加表/加约束；不改已有外键为 CASCADE；用 `npm run db:generate` 生成，新迁移编号 0013。
- 访客 TTL 24 小时；Cookie 名 `tw_guest`，统计会话 Cookie 名 `tw_sid`。
- 限额常量：比价方案 5、每方案报价 20、导入草稿 10、积分批次 30、积分流水 100、保存方案 20；建访客每 IP 每小时 5 个；全站有效访客上限 300。
- 统计不存 IP、UA 原文、邮箱；事件保留 180 天；管理员会话不记录事件。
- 访客 403 文案固定为：`试用版未开放此功能，可看案例页了解`；超限文案：`试用版已达上限：{名称}最多 {N} 个`；名额满：`试用名额已满，请稍后再来`。
- 页脚隐私文案固定为：`试用数据 24 小时后删除；匿名统计仅记录功能使用次数，不含个人信息。`
- 界面只有中文；沿用现有 Tailwind 设计系统和组件。
- 不连接生产、不部署、不 push；只在本地隔离测试库上验证。

## Review Focus

- 访客 Cookie 签名有效但 DB 行已被清理：必须当作未登录，而不是 500 或落到别的 owner。→ Task 2 测试 `verifies signature but rejects deleted guest`。
- 并发双击“立即试用”：同一 IP 连点不能绕过每小时 5 个的限流（先占位后建库）。→ Task 4 测试 `limiter reserves before creation`。
- 示例数据生成中途失败：不能留下半套数据的访客身份。→ Task 4 测试 `failed seeding removes the half-created guest`。
- 访客在额度临界点并发新增：不得超过上限超过 1 条（接受 count-then-insert 的已知上限，用 `ponytail:` 注释标明）。→ Task 5 测试 `rejects at limit`。
- 清理与正在使用中的访客：未过期访客数据一条不少；Owner 的 `audit_logs` 不受影响。→ Task 3 逐表计数测试。

---

### Task 1: Schema 与迁移

**Files:**
- Modify: `src/db/schema.ts`（`owners` 约第 138 行；文件末尾新增表）
- Create: `drizzle/0013_*.sql`（由 drizzle-kit 生成）
- Test: `tests/integration/guest-schema.test.ts`

**Interfaces:**
- Produces: `ownerKind` pgEnum(`"owner" | "guest"`)；`owners.kind`（notNull，default `"owner"`）、`owners.expiresAt`（timestamptz，nullable）；CHECK `owner_guest_expiry`：`(kind = 'guest') = (expires_at IS NOT NULL)`。
- Produces: `analyticsEvent` pgEnum，值依次为 `home_view, case_view, sandbox_start, booking_view, quote_added, quote_import_used, comparison_viewed, calculator_used, points_recorded, sandbox_reset`；`analyticsActor` pgEnum(`anonymous | guest`)；表 `analytics_events(id uuid pk, session_id uuid not null, actor analytics_actor not null, event analytics_event not null, occurred_at timestamptz not null default now())`，索引 `(occurred_at)`。

- [ ] **Step 1: 写失败测试**（沿用 `tests/integration/v11c-opportunities.test.ts` 的连接与 `migrate` 方式）

```ts
it("rejects guest without expiry and owner with expiry", async () => {
  await expect(db.insert(s.owners).values({ kind: "guest" })).rejects.toThrow();
  await expect(db.insert(s.owners).values({ kind: "owner", authSubject: `${randomUUID()}@t.local`, expiresAt: new Date() })).rejects.toThrow();
  const [g] = await db.insert(s.owners).values({ kind: "guest", expiresAt: new Date(Date.now() + 864e5) }).returning();
  expect(g.authSubject).toBeNull();
});
it("defaults existing owners to kind owner", async () => {
  const [o] = await db.insert(s.owners).values({ authSubject: `${randomUUID()}@t.local` }).returning();
  expect(o.kind).toBe("owner");
});
it("stores analytics events", async () => {
  const [e] = await db.insert(s.analyticsEvents).values({ sessionId: randomUUID(), actor: "anonymous", event: "home_view" }).returning();
  expect(e.occurredAt).toBeInstanceOf(Date);
});
```

- [ ] **Step 2: 运行确认失败** — `npm run test:db -- tests/integration/guest-schema.test.ts`，期望 FAIL（`kind` 不存在）。
- [ ] **Step 3: 改 schema 并生成迁移** — `npm run db:generate`；检查生成的 SQL 只有 `CREATE TYPE`、`ALTER TABLE owners ADD COLUMN`、`ADD CONSTRAINT`、`CREATE TABLE analytics_events`、`CREATE INDEX`，没有 DROP。
- [ ] **Step 4: 运行通过** — 同 Step 2 命令 PASS；`npm run db:check` PASS。
- [ ] **Step 5: Commit** — `feat: add guest owner kind and analytics events schema`

---

### Task 2: 访客身份与写入口白名单

**Files:**
- Create: `src/modules/guest/cookie.ts`
- Modify: `src/modules/personal/auth.ts`
- Modify: `src/app/api/personal/_shared.ts`
- Modify（加 `allowGuest`）: `src/app/api/personal/bookings/route.ts`、`bookings/[id]/route.ts`、`bookings/[id]/quotes/route.ts`、`bookings/[id]/quotes/[quoteId]/route.ts`、`bookings/imports/route.ts`、`bookings/imports/[importId]/route.ts`、`bookings/[id]/imports/[importId]/quote/route.ts`、`membership/route.ts`、`points/route.ts`、`scenarios/route.ts`、`scenarios/[id]/route.ts`、`summary/route.ts`、`reminders/[id]/route.ts`
- Modify（未登录重定向改 `/#try`）: `src/app/me/page.tsx:16`、`src/app/me/records/page.tsx:20`、`src/app/booking/page.tsx:8`、`src/app/booking/[id]/page.tsx`
- Test: `tests/unit/guest-cookie.test.ts`、`tests/unit/guest-route-whitelist.test.ts`、`tests/integration/guest-identity.test.ts`

**Interfaces:**
- Produces（`cookie.ts`）：`GUEST_COOKIE = "tw_guest"`；`signGuestCookie(ownerId: string, expiresAt: Date, secret: string): string`（格式 `${ownerId}.${expiresAtMs}.${base64url(hmac)}`，HMAC-SHA256，key = `HMAC(secret, "travelwise-guest-cookie-v1")`）；`verifyGuestCookie(value: string | undefined, secret: string, now?: Date): { ownerId: string; expiresAt: Date } | null`（用 `timingSafeEqual`；过期、格式错、签名错都返回 null）。secret 取 `process.env.AUTH_SECRET`。
- Produces（`auth.ts`）：`type Actor = { id: string; kind: "owner" | "guest"; expiresAt: Date | null }`；`getOwner(): Promise<Actor | null>`——管理员会话优先（行为同现状，返回 `kind:"owner"`），否则读 `tw_guest` Cookie 并在 DB 中确认 `kind='guest' AND expires_at > now()`；`requireOwner(): Promise<Actor>`；`withOwner<T>(actor: Actor, fn: () => Promise<T>): Promise<T>`（AsyncLocalStorage，设置后 `getOwner()` 直接返回它，仅供 Task 3 测试造数据和 Task 4 生成示例数据）；`PersonalForbiddenError`。
- Produces（`_shared.ts`）：`ownerApi(request: NextRequest, mutate = false, options: { allowGuest?: boolean } = {}): Promise<Actor>`——`actor.kind==="guest" && !options.allowGuest` 时抛 `PersonalForbiddenError`；`apiError` 将其映射为 403 + 固定文案。

- [ ] **Step 1: Cookie 单元测试**

```ts
const secret = "unit-secret"; const exp = new Date(Date.now() + 3600e3);
it("round-trips", () => expect(verifyGuestCookie(signGuestCookie(id, exp, secret), secret)?.ownerId).toBe(id));
it("rejects tampered owner id", () => { const [, e, sig] = signGuestCookie(id, exp, secret).split("."); expect(verifyGuestCookie(`${randomUUID()}.${e}.${sig}`, secret)).toBeNull(); });
it("rejects expired", () => expect(verifyGuestCookie(signGuestCookie(id, new Date(Date.now() - 1), secret), secret)).toBeNull());
it("rejects other secret and garbage", () => { expect(verifyGuestCookie(signGuestCookie(id, exp, secret), "x")).toBeNull(); expect(verifyGuestCookie("a.b", secret)).toBeNull(); expect(verifyGuestCookie(undefined, secret)).toBeNull(); });
```

- [ ] **Step 2: 路由白名单静态测试** — 读取 `src/app/api/personal/**/route.ts` 全部文件：断言每个导出的 HTTP 方法体内都调用了 `ownerApi(`；断言恰好以下文件含 `allowGuest: true`：上面 Modify 列表中的 13 个；断言 `bookings/[id]/evidence/**`、`actions/**`、`tasks/**`、`rewards/**`、`qualification/**`、`opportunities/**` 不含 `allowGuest`。
- [ ] **Step 3: 身份集成测试**（mock `next/headers` 的 `cookies()` 与 `@/modules/admin/auth` 的 `getAdmin`）
  - `admin session wins over guest cookie`：同时有管理员会话和有效访客 Cookie → `getOwner()` 返回 `kind:"owner"`。
  - `verifies signature but rejects deleted guest`：有效签名、DB 中删除该行 → `null`。
  - `rejects expired guest row`：DB `expires_at` 已过 → `null`。
  - `withOwner overrides resolution`：`withOwner(a, () => getOwner())` 返回 `a`。
- [ ] **Step 4: 运行确认失败** — `npm test -- tests/unit/guest-cookie.test.ts tests/unit/guest-route-whitelist.test.ts`、`npm run test:db -- tests/integration/guest-identity.test.ts` 均 FAIL。
- [ ] **Step 5: 实现** `cookie.ts`、`auth.ts`、`_shared.ts`、13 个路由加 `{ allowGuest: true }`、4 个页面重定向改 `/#try`。证据路由 `bookings/[id]/evidence/route.ts` 先 `ownerApi` 后 `requireOwner` 的顺序保持不变。
- [ ] **Step 6: 运行通过** — Step 4 命令 PASS；`npm run check` PASS；现有 `tests/unit/security-routes.test.ts` 若 mock 了 `requireOwner` 返回值，补 `kind:"owner"`。
- [ ] **Step 7: Commit** — `feat: resolve guest actors and gate personal writes by whitelist`

---

### Task 3: 过期访客清理

**Files:**
- Create: `src/modules/guest/cleanup.ts`、`scripts/guest-cleanup.ts`
- Modify: `package.json`（scripts 加 `"guest:cleanup": "node --env-file-if-exists=.env --import tsx scripts/guest-cleanup.ts"`）
- Modify: `src/app/admin/audit/page.tsx`（及其查询）默认排除 `actor_owner_id` 属于 guest 的记录
- Test: `tests/integration/guest-cleanup.test.ts`

**Interfaces:**
- Produces: `deleteGuestOwners(db: Database, target: { expiredBefore: Date } | { ownerIds: string[] }, batchSize = 200): Promise<{ owners: number }>`——单事务；先选出目标 id：`SELECT id FROM owners WHERE kind='guest' AND (expires_at < $expiredBefore | id = ANY($ownerIds)) LIMIT batchSize`（`ownerIds` 分支同样带 `kind='guest'`）；再按外键依赖顺序对以下表逐个 `DELETE ... WHERE owner_id = ANY(ids)`（`audit_logs` 用 `actor_owner_id`）：`booking_quotes`、`booking_quote_imports`、`booking_plans`、`reward_records`、`action_tasks`、`point_transactions`、`actions`、`point_batches`、`saved_scenarios`、`opportunity_profiles`、`personal_reminders`、`wallets`、`audit_logs`，最后 `owners`。实施者需按 `src/db/schema.ts` 实际外键核对顺序，若表名/列名不同以 schema 为准。
- Produces: `deleteOldAnalyticsEvents(db: Database, before: Date): Promise<number>`（表来自 Task 1；本任务一并实现，阈值 180 天）。
- `scripts/guest-cleanup.ts`：调用两者，输出一行 JSON `{ ranAt, guests, events }`，模式同 `scripts/radar-runner.ts`。

- [ ] **Step 1: 测试** — `cleanup removes only expired guests`：建 Owner + 2 个过期访客 + 1 个未过期访客，每个都在 `withOwner` 下用真实 service 写入钱包、积分、比价方案和报价、计算方案（同时产生审计记录）；记录上述 14 张表按 owner 分组的行数；执行 `deleteGuestOwners(db, { expiredBefore: now })`；断言 Owner 与未过期访客每张表计数不变，过期访客在每张表计数为 0，返回 `{ owners: 2 }`。`ownerIds path refuses non-guest`：传入 Owner id → 返回 `{ owners: 0 }` 且数据不变。`deletes events older than 180 days`。
- [ ] **Step 2–4:** 失败 → 实现 → 通过；另跑 `npm run guest:cleanup` 对本地开发库输出合法 JSON。
- [ ] **Step 5: Commit** — `feat: clean up expired guest sandboxes`

---

### Task 4: 建访客、示例数据、重置

**Files:**
- Create: `src/modules/guest/limiter.ts`、`src/modules/guest/service.ts`、`src/modules/guest/sample-data.ts`
- Create: `src/app/api/guest/start/route.ts`、`src/app/api/guest/reset/route.ts`
- Test: `tests/unit/guest-limiter.test.ts`、`tests/integration/guest-lifecycle.test.ts`

**Interfaces:**
- Consumes: Task 2 `withOwner`、`signGuestCookie`、`GUEST_COOKIE`；Task 3 `deleteGuestOwners`；现有 service：`upsertMembership`、`addPoints`、`saveScenario`（`src/modules/personal/service.ts`），`createBookingPlan`、`addBookingQuote`（`src/modules/booking/service.ts`）。
- Produces（`limiter.ts`）：`createIpLimiter(limit = 5, windowMs = 3600e3): { consume(ip: string, now?: number): boolean }`（Map 计数，先占位；窗口过期条目在 consume 时顺带清掉）；`clientIp(request: Request): string`（取 `x-forwarded-for` 第一个值 trim，否则 `"unknown"`；注释说明生产 nginx 用 `$remote_addr` 覆盖该头）。
- Produces（`service.ts`）：`GUEST_TTL_MS = 24 * 3600e3`；`ACTIVE_GUEST_CAP = 300`；`createGuest(now = new Date(), options: { cap?: number } = {}): Promise<{ ownerId: string; expiresAt: Date }>`——检查有效访客数 < `options.cap ?? ACTIVE_GUEST_CAP`（否则抛 `GuestCapacityError`），插入 guest owner，`withOwner` 内调用 `seedGuestSampleData()`，失败则调用 `deleteGuestOwners(db, { ownerIds: [id] })` 后重抛；`class GuestCapacityError`。
- Produces（`sample-data.ts`）：`seedGuestSampleData(now: Date): Promise<void>`——只调用现有 service，相对 `now` 生成：锦江荟会员钱包（program code `jinjiang-rewards`，由 `db:init` 写入；不存在时跳过钱包和积分）、4 个积分批次（其中 1 个 20 天后到期）、1 个比价方案（酒店名“示例酒店 · 上海”）含 3 条报价（2 条同条件可严格比较、1 条早餐/退改条件不同）、1 个保存的计算方案。所有名称/备注带“示例”字样。
- Produces（路由）：`POST /api/guest/start`（表单提交；`sameOrigin` 校验；管理员会话 → 303 `/`；限流失败 → 303 `/?trial=limited#try`；`GuestCapacityError` → 303 `/?trial=full#try`；成功 → 设 `tw_guest`（httpOnly、SameSite=Lax、Path=/、`Secure` 仅生产、`Expires`=expiresAt）并 303 `/me`）；`POST /api/guest/reset`（必须当前是访客；先删当前访客再 `createGuest`，同样设 Cookie 并 303 `/me`）。统计事件在 Task 6 接入。

- [ ] **Step 1: 限流单元测试** — `limiter reserves before creation`：同一 ip 连续 `consume` 第 6 次返回 false；不同 ip 互不影响；窗口过后恢复。`clientIp` 取首个值、缺省为 `"unknown"`。
- [ ] **Step 2: 生命周期集成测试**
  - `seeds sample data visible only to that guest`：建两个访客，各自 `withOwner` 下 `listBookingPlans()` 各 1 个方案且 id 不同；`dashboard()` 积分批次 4 个。
  - `sample booking compares two quotes and blocks the third`：`getBookingPlan(id)` 返回的比较结果中，两条同条件报价可比并给出有效成本更低的一条，第三条（早餐/退改不同）被标为不可直接比较（字段以 `getBookingPlan` 实际返回结构为准）。
  - `failed seeding removes the half-created guest`：mock `saveScenario` 抛错 → `createGuest` 抛错且 `owners` 中无该 guest，各个人表无残留。
  - `refuses beyond active cap`：`createGuest(now, { cap: 1 })` 第一次成功、第二次抛 `GuestCapacityError`。
- [ ] **Step 3: 运行确认失败**；**Step 4: 实现**；**Step 5: 运行通过**（命令同 Task 2 模式）。
- [ ] **Step 6: Commit** — `feat: create seeded guest sandboxes with rate limit and reset`

---

### Task 5: 访客额度

**Files:**
- Create: `src/modules/guest/quota.ts`
- Modify: `src/modules/booking/service.ts`（`createBookingPlan`、`addBookingQuote`、`createQuoteImport`、`saveImportedQuote`）、`src/modules/personal/service.ts`（`addPoints`、`adjustPoints`、`consumePoints`、`expirePoints`、`saveScenario`）
- Test: `tests/integration/guest-quota.test.ts`

**Interfaces:**
- Produces: `GUEST_LIMITS = { bookingPlans: 5, quotesPerPlan: 20, quoteImports: 10, pointBatches: 30, pointTransactions: 100, scenarios: 20 } as const`；`GUEST_LIMIT_LABELS`（中文名：比价方案、报价、导入草稿、积分批次、积分流水、计算方案）；`assertGuestQuota(actor: Actor, kind: keyof typeof GUEST_LIMITS, scope?: { planId: string }): Promise<void>`——`actor.kind!=="guest"` 直接返回；否则 count 后 `>= limit` 抛 `Error("试用版已达上限：{名称}最多 {N} 个")`（中文消息会被现有 `apiError` 原样返回）。`// ponytail: count-then-insert，并发下可能超 1 条；需要硬上限时改为行锁或约束`。
- 调用位置：各 service 在 `requireOwner()` 之后、写入之前调用。

- [ ] **Step 1: 测试** — `rejects at limit`：访客建满 5 个方案后第 6 个抛出含 `最多 5 个` 的错误；`owner is unlimited`：Owner 建第 6 个成功；`quotes counted per plan`：两个方案各 20 条报价均成功，第 21 条失败。
- [ ] **Step 2–4:** 失败 → 实现 → 通过。
- [ ] **Step 5: Commit** — `feat: enforce guest sandbox quotas`

---

### Task 6: 使用统计

**Files:**
- Create: `src/modules/analytics/service.ts`、`src/app/api/events/route.ts`、`src/components/track-event.tsx`、`src/app/admin/analytics/page.tsx`
- Modify（服务端记录）: `src/app/api/guest/start/route.ts`、`src/app/api/guest/reset/route.ts`、`src/app/api/personal/bookings/[id]/quotes/route.ts`（POST）、`bookings/[id]/imports/[importId]/quote/route.ts`（POST）、`bookings/imports/route.ts`（POST）、`points/route.ts`（POST 成功）
- Modify（前端埋点）: `src/app/page.tsx`、`src/app/booking/page.tsx`、`src/app/booking/[id]/page.tsx`（报价 ≥2 时 `comparison_viewed`）、`src/app/calculate/calculator-center.tsx`（首次算出结果时 `calculator_used`，每页面实例一次）
- Modify: 管理后台导航加“使用统计”入口（与 `/admin/radar` 同处）
- Test: `tests/integration/analytics.test.ts`、`tests/unit/analytics-route.test.ts`

**Interfaces:**
- Produces（service）：`SID_COOKIE = "tw_sid"`；`recordEvent(event: AnalyticsEvent, ctx: { sessionId: string; actor: "anonymous" | "guest" }): Promise<void>`（吞掉所有错误，只 `console.error` 固定文案）；`trackForRequest(request: Request, event: AnalyticsEvent, actor: Actor | null): Promise<void>`（管理员 `kind:"owner"` 不记；`sessionId` 取 `tw_sid`，没有则不记）；`funnel(days: 7 | 30, now?: Date): Promise<{ step: AnalyticsEvent; sessions: number }[]>`——按步骤 `home_view → sandbox_start → booking_view → (quote_added|quote_import_used 合并为一步，step 记为 "quote_added") → comparison_viewed` 统计各步不同 `session_id` 数，且要求同一 session 已出现过前一步；`dailyCounts(days: 7 | 30, now?: Date): Promise<{ day: string; event: AnalyticsEvent; count: number }[]>`（香港时区按日）。
- Produces（`/api/events` POST）：body `{ event }`，Zod 校验只接受 `home_view | case_view | booking_view | comparison_viewed | calculator_used`；`sameOrigin` 校验；每 IP 每分钟 60 次（复用 `createIpLimiter(60, 60e3)`）；无 `tw_sid` 时生成并以 httpOnly、SameSite=Lax、1 年有效期写回；管理员会话直接 204 不记；始终返回 204。
- Produces（`TrackEvent`）：`"use client"` 组件 `<TrackEvent event="home_view" />`，Task 7 在 `/case` 页面使用 `case_view`。挂载时 `navigator.sendBeacon("/api/events", Blob(JSON))`，`useRef` 防重复。
- `/admin/analytics`：`requireAdmin()`；`?days=7|30`；两张服务端渲染表格（漏斗：步骤、会话数、相对上一步转化率；按日事件数）。

- [ ] **Step 1: 测试** — 集成：插入 3 个 session——A：home_view→sandbox_start→booking_view→quote_import_used→comparison_viewed；B：home_view→sandbox_start→booking_view；C：只有 sandbox_start。断言 `funnel(7).map(x => x.sessions)` 等于 `[2, 2, 2, 1, 1]`（C 缺前一步 home_view，不计）。`recordEvent swallows db errors`。单元：路由拒绝不在白名单的事件名（`sandbox_start` → 204 且未写库）、跨源 403、管理员不记录。
- [ ] **Step 2–4:** 失败 → 实现 → 通过。
- [ ] **Step 5: Commit** — `feat: add anonymous usage funnel analytics`

---

### Task 7: 首页、试用条、案例页

**Files:**
- Modify: `src/app/page.tsx`、`src/components/app-shell.tsx`、`src/app/layout.tsx`（向 AppShell 传访客状态）
- Create: `src/app/case/page.tsx`、`src/components/guest-banner.tsx`
- Test: `tests/e2e/guest-sandbox-db.spec.ts`（本任务只写首页/案例页可见性用例，完整链路在 Task 8）

**Interfaces:**
- Consumes: Task 2 `getOwner()`、Task 4 `/api/guest/start`、`/api/guest/reset`，Task 6 `TrackEvent`。
- 首页（`id="try"` 的区块）：首屏标题 `住酒店，积分到底值多少钱？`；主按钮 `立即试用（无需注册）`（`<form method="post" action="/api/guest/start">`）；次按钮 `看案例故事` → `/case`；`?trial=limited` 显示“操作太频繁，请一小时后再试”，`?trial=full` 显示名额满文案；管理员已登录时主按钮替换为提示 `你已以管理员登录，请在无痕窗口中试用`；访客已在会话中时主按钮变为 `继续试用` → `/me`。第二屏三张工具卡：多渠道比价（`/booking`）、积分账本与到期提醒（`/me/records#points`）、积分价值计算器（`/calculate`）。现有活动/攻略区保留，区块标题改为 `情报系统示例：锦江荟`，副标题说明“雷达监控 → 人工审核 → 发布”。
- `GuestBanner`：访客会话时在页头下方显示 `你正在试用，数据将在 {H} 小时后删除` + `重新开始`（POST `/api/guest/reset`）+ `看案例故事`。
- 导航：未登录访客显示 `试用`（→ `/#try`）；访客会话显示 `我的`、`比价`；管理员原样。
- 页脚：固定隐私文案。
- `/case`：公开、`force-static`；六段：问题、拆解（情报 / 计算 / 个人账本）、关键取舍（雷达只提醒不自动发布；证据不足不发布——双十一活动 2026-10-29 核验为 NEEDS_REVIEW 未发布；访客沙盒先于注册；金额用整数分）、结果（只写开发事实：2026-10-09 起步、V1 于 2026-10-24 上线、V1.2 于 2026-10-31 上线、单元/集成/E2E 测试数以 `npm test`/`test:db`/`test:e2e:db` 实际输出为准；外加占位行 `上线后的真实使用数据：待更新`）、复盘（功能多但自用没跑起来，因此转向作品集与公开试用）、下一步。文案由实施者按此结构起草，**标注 `<!-- 待 Owner 审定 -->` 注释**，不得出现预估或虚构数字。

- [ ] **Step 1: E2E 用例** — `首页未登录显示试用入口和案例链接`（`立即试用（无需注册）`、`看案例故事` 可见；`情报系统示例：锦江荟` 可见）；`案例页公开可访问`（`/case` 200，含六个段落标题）；`页脚含隐私说明`。
- [ ] **Step 2–4:** 失败 → 实现 → 通过：`npm run test:e2e:db -- tests/e2e/guest-sandbox-db.spec.ts`。
- [ ] **Step 5: Commit** — `feat: portfolio home, guest banner and case study page`

---

### Task 8: 访客端到端链路与总验证

**Files:**
- Modify: `tests/e2e/guest-sandbox-db.spec.ts`
- Modify: `PROJECT_STATUS.md`（顶部新增一节，格式同现有条目）
- Modify: `.env.example`（注释说明 `AUTH_SECRET` 同时用于访客 Cookie 签名）

- [ ] **Step 1: E2E（桌面 + 手机项目都跑）**
  - `访客从首页进入沙盒并完成比价`：点 `立即试用（无需注册）` → 到 `/me`，看到试用条和示例积分 → 进入 `/booking` 示例方案 → 新增一条与示例同条件的报价 → 页面出现比价结论。
  - `重新开始得到新沙盒`：点 `重新开始` 后示例方案 id 改变，之前新增的报价不在。
  - `两个访客互相不可见`：两个独立 browser context 各建沙盒，A 的方案 id 在 B 的 `/booking/{id}` 返回 404/不可见。
  - `访客被拒绝的能力`：访客请求 `/admin` 跳登录；`page.request` 调用 `POST /api/personal/actions`、`/api/personal/tasks`、`/api/personal/rewards/credit`、`/api/personal/opportunities`、`/api/personal/qualification`、`/api/personal/bookings/{id}/evidence` 均 403 且正文含 `试用版未开放此功能`。
  - `管理员登录时首页提示用无痕窗口`。
  - `后台统计看到漏斗`：跑完上述用例后管理员登录 `/admin/analytics`，`sandbox_start` 行会话数 ≥ 1。
- [ ] **Step 2: 全量验证** — 依次运行并全部通过：`npm run check`、`npm run build`、`npm run test:db`、`npm run test:e2e -- --workers=1`、`npm run test:e2e:db -- --workers=1`。现有用例不得新增 SKIP（与 `PROJECT_STATUS.md` 记录的基线对比）。
- [ ] **Step 3: 更新 `PROJECT_STATUS.md`** — 记录交付范围、测试数、迁移 0013、未部署、案例页文案待 Owner 审定、部署前需只读核查生产 nginx `limit_req`/`limit_conn`。
- [ ] **Step 4: Commit** — `test: cover guest sandbox end to end and record status`
