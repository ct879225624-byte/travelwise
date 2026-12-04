import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const PRIVACY = "试用数据 24 小时后删除；匿名统计仅记录功能使用次数，不含个人信息。";

// Public pages: these also run in the DEMO suite (no database needed).
test("首页未登录显示试用入口和案例链接", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "住酒店，积分到底值多少钱？" })).toBeVisible();
  await expect(page.getByRole("button", { name: "立即试用（无需注册）" })).toBeVisible();
  await expect(page.getByRole("link", { name: "看案例故事" }).first()).toHaveAttribute("href", "/case");
  await expect(page.getByRole("heading", { name: "情报系统示例：锦江荟" })).toBeVisible();
  for (const tool of ["多渠道比价", "积分账本与到期提醒", "积分价值计算器"]) await expect(page.getByRole("heading", { name: tool })).toBeVisible();
});

test("案例页公开可访问", async ({ page }) => {
  const response = await page.goto("/case");
  expect(response?.status()).toBe(200);
  for (const title of ["问题", "拆解", "关键取舍", "结果", "复盘", "下一步"]) await expect(page.getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
});

test("页脚含隐私说明", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(PRIVACY)).toBeVisible();
});

// Guest sandbox end to end: needs the isolated PostgreSQL E2E database.
// Each test uses its own X-Forwarded-For so the 5-per-IP-per-hour start limit never trips across tests and projects.
test.describe("访客沙盒（PostgreSQL）", () => {
  test.skip(!process.env.TEST_DATABASE_URL, "需要 PostgreSQL E2E 配置");
  const SAMPLE = "示例酒店 · 上海";
  const fakeIp = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join(".")}`;
  type Plan = { id: string; hotelName: string; checkIn: string; checkOut: string; roomType: string; guests: number; breakfast: string; cancellationPolicy: string; quotes: { channel: string }[] };

  async function startSandbox(page: Page) {
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": fakeIp() });
    const beacon = page.waitForResponse((response) => response.url().endsWith("/api/events"));
    await page.goto("/");
    await beacon; // home_view sets the anonymous tw_sid before the sandbox starts
    await page.getByRole("button", { name: "立即试用（无需注册）" }).click();
    await expect(page).toHaveURL(/\/me$/);
    await expect(page.getByTestId("guest-banner")).toContainText("你正在试用，数据将在 24 小时后删除");
  }
  async function plans(page: Page) {
    const response = await page.request.get("/api/personal/bookings");
    expect(response.status()).toBe(200);
    return await response.json() as Plan[];
  }
  const origin = (page: Page) => ({ Origin: new URL(page.url()).origin });

  test("访客从首页进入沙盒并完成比价", async ({ page }) => {
    await startSandbox(page);
    await expect(page.getByText("锦江荟 · 金卡").first()).toBeVisible();
    await expect(page.getByText("10,000 分").first()).toBeVisible();
    const sample = (await plans(page)).find((plan) => plan.hotelName === SAMPLE)!;
    expect(sample.quotes).toHaveLength(2);
    const added = await page.request.post(`/api/personal/bookings/${sample.id}/quotes`, { headers: origin(page), data: {
      channel: "E2E 渠道 D", originalPrice: "600.00", taxes: "0.00", pointsUsed: "0", pointsEarned: "0", pointValue: "0.03", quotedAt: new Date().toISOString(),
      roomType: sample.roomType, breakfast: sample.breakfast, cancellationPolicy: sample.cancellationPolicy, checkIn: sample.checkIn, checkOut: sample.checkOut, guests: sample.guests, idempotencyKey: randomUUID(),
    } });
    expect(added.status(), await added.text()).toBe(201);
    await page.goto(`/booking/${sample.id}`);
    const card = page.locator("article").filter({ hasText: SAMPLE }).filter({ hasText: "E2E 渠道 D" });
    await expect(card.getByText("按当前已确认假设，E2E 渠道 D 的有效成本最低。")).toBeVisible();
  });

  test("重新开始得到新沙盒", async ({ page }) => {
    await startSandbox(page);
    const before = (await plans(page)).find((plan) => plan.hotelName === SAMPLE)!;
    const added = await page.request.post(`/api/personal/bookings/${before.id}/quotes`, { headers: origin(page), data: {
      channel: "E2E 重置前报价", originalPrice: "600.00", taxes: "0.00", pointsUsed: "0", pointsEarned: "0", pointValue: "0.03", quotedAt: new Date().toISOString(),
      roomType: before.roomType, breakfast: before.breakfast, cancellationPolicy: before.cancellationPolicy, checkIn: before.checkIn, checkOut: before.checkOut, guests: before.guests, idempotencyKey: randomUUID(),
    } });
    expect(added.status()).toBe(201);
    await page.getByTestId("guest-banner").getByRole("button", { name: "重新开始" }).click();
    await expect(page).toHaveURL(/\/me$/);
    const after = await plans(page);
    expect(after.map((plan) => plan.id)).not.toContain(before.id);
    expect(after.find((plan) => plan.hotelName === SAMPLE)!.quotes.map((quote) => quote.channel)).not.toContain("E2E 重置前报价");
  });

  test("两个访客互相不可见", async ({ page, browser }) => {
    await startSandbox(page);
    const mine = (await plans(page)).map((plan) => plan.id);
    const other = await browser.newContext();
    try {
      const otherPage = await other.newPage();
      await startSandbox(otherPage);
      const theirs = (await plans(otherPage)).map((plan) => plan.id);
      expect(theirs.some((id) => mine.includes(id))).toBe(false);
      expect((await otherPage.request.get(`/api/personal/bookings/${mine[0]}`)).status()).not.toBe(200);
      await otherPage.goto(`/booking/${mine[0]}`);
      await expect(otherPage.getByText(SAMPLE, { exact: true }).first()).toBeVisible(); // only their own sample plans render
      expect((await otherPage.request.get(`/api/personal/bookings/${mine[0]}/quotes`)).status()).not.toBe(200);
    } finally { await other.close(); }
  });

  test("访客被拒绝的能力", async ({ page }) => {
    await startSandbox(page);
    const planId = (await plans(page))[0].id;
    for (const path of ["/api/personal/actions", "/api/personal/tasks", "/api/personal/rewards/credit", "/api/personal/opportunities", "/api/personal/qualification"]) {
      const response = await page.request.post(path, { headers: origin(page), data: {} });
      expect(response.status(), path).toBe(403);
      expect(await response.text(), path).toContain("试用版未开放此功能");
    }
    const evidence = await page.request.post(`/api/personal/bookings/${planId}/evidence`, { headers: origin(page), multipart: { file: { name: "quote.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") } } });
    expect(evidence.status()).toBe(403);
    expect(await evidence.text()).toContain("试用版未开放此功能");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("管理员登录时首页提示用无痕窗口", async ({ page }) => {
    await loginAdmin(page);
    await page.goto("/");
    await expect(page.getByText("你已以管理员登录，请在无痕窗口中试用")).toBeVisible();
    await expect(page.getByRole("button", { name: "立即试用（无需注册）" })).toHaveCount(0);
  });

  test("后台统计看到漏斗", async ({ page, browser }) => {
    const visitor = await browser.newContext();
    try { await startSandbox(await visitor.newPage()); } finally { await visitor.close(); }
    await loginAdmin(page);
    await page.goto("/admin/analytics");
    const sessions = Number(await page.locator('tr[data-step="sandbox_start"] td').nth(1).textContent());
    expect(sessions).toBeGreaterThanOrEqual(1);
  });
});

async function loginAdmin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("邮箱").fill("admin@test.travelwise.local");
  await page.getByLabel("密码").fill("TravelWiseTest!2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
