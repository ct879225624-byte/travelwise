import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });
async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("邮箱").fill("admin@test.travelwise.local");
  await page.getByLabel("密码").fill("TravelWiseTest!2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
async function mutate(page: Page, url: string, body: Record<string, unknown>, method = "POST") {
  const response = await page.request.fetch(url, { method, data: body, headers: { Origin: new URL(page.url()).origin } });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

test("V1.2 酒店报价比较、历史和状态在 Owner 会话下可操作", async ({ page }, info) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires isolated PostgreSQL");
  test.setTimeout(120000);
  await login(page);
  const key = randomUUID();
  const hotelName = `V1.2 测试酒店 ${key.slice(0, 8)}`;
  const plan = await mutate(page, "/api/personal/bookings", { hotelName, city: "上海", checkIn: "2026-12-10T00:00:00+08:00", checkOut: "2026-12-12T00:00:00+08:00", roomType: "高级大床房", guests: 2, breakfast: "含早", cancellationPolicy: "入住前一天可取消", currency: "CNY", targetPrice: "900.00", nextCheckAt: "2026-11-30T10:00:00+08:00", idempotencyKey: key });
  const planId = plan.plan.id as string;
  let evidencePath = "";
  try {
    const evidenceResponse = await page.request.post(`/api/personal/bookings/${planId}/evidence`, { headers: { Origin: new URL(page.url()).origin }, multipart: { file: { name: "quote.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") } } });
    expect(evidenceResponse.status()).toBe(200);
    const evidence = await evidenceResponse.json() as { path: string; mime: string; size: number };
    evidencePath = evidence.path;
    expect(evidence.path).toContain(`.private-evidence/`); expect(evidence.mime).toBe("image/png");
    await mutate(page, `/api/personal/bookings/${planId}/quotes`, { channel: "官方直订", originalPrice: "850.00", taxes: "50.00", fees: "0.00", discount: "20.00", pointsUsed: "0", pointsEarned: "1000", pointValue: "0.02", quotedAt: "2026-10-30T10:00:00+08:00", sourceUrl: "https://example.com/booking-quote-a", evidencePath: evidence.path, evidenceMime: evidence.mime, evidenceSize: evidence.size, roomType: "高级大床房", breakfast: "含早", cancellationPolicy: "入住前一天可取消", checkIn: "2026-12-10T00:00:00+08:00", checkOut: "2026-12-12T00:00:00+08:00", guests: 2, confirmedBenefits: [], idempotencyKey: randomUUID() });
    await mutate(page, `/api/personal/bookings/${planId}/quotes`, { channel: "渠道比价", originalPrice: "820.00", taxes: "50.00", fees: "0.00", discount: "0.00", pointsUsed: "500", pointsEarned: "1000", pointValue: "0.02", quotedAt: "2026-10-30T11:00:00+08:00", sourceUrl: "https://example.com/booking-quote-b", roomType: "高级大床房", breakfast: "含早", cancellationPolicy: "入住前一天可取消", checkIn: "2026-12-10T00:00:00+08:00", checkOut: "2026-12-12T00:00:00+08:00", guests: 2, confirmedBenefits: [], idempotencyKey: randomUUID() });
    const quoteRows = await (await page.request.get(`/api/personal/bookings/${planId}/quotes`)).json() as Array<{ id: string }>;
    const evidenceDownload = await page.request.get(`/api/personal/bookings/${planId}/evidence/${quoteRows[0].id}`);
    expect(evidenceDownload.status()).toBe(200); expect(evidenceDownload.headers()["content-type"]).toContain("image/png");
    await page.goto(`/booking/${planId}`);
    const card = page.locator("article").filter({ hasText: hotelName });
    await expect(card.getByRole("heading", { name: hotelName, exact: true })).toBeVisible();
    await expect(card.getByText("多方案并排比较", { exact: true })).toBeVisible();
    await expect(card.getByText(/有效成本最低/)).toBeVisible();
    await card.getByRole("button", { name: "查看价格历史", exact: true }).click();
    await expect(card.getByText("价格历史（仅同渠道、可比条件）", { exact: true })).toBeVisible();
    const engine = await (await page.request.get("/api/personal/opportunities")).json();
    expect(engine.reminders.some((reminder: { title: string; active: boolean }) => reminder.active && reminder.title.includes("达到目标价格"))).toBe(true);
    await mkdir("docs/screenshots/v1.2", { recursive: true });
    await page.screenshot({ path: `docs/screenshots/v1.2/booking-comparison-${info.project.name}.png`, fullPage: true });
    const updated = await mutate(page, `/api/personal/bookings/${planId}`, { status: "booked", actualBookedPrice: "880.00", actualBookedCurrency: "CNY", bookedAt: new Date().toISOString() }, "PATCH");
    expect(updated.status).toBe("booked");
    const readBack = await page.request.get(`/api/personal/bookings/${planId}`);
    expect(readBack.status()).toBe(200);
  } finally {
    await page.request.delete(`/api/personal/bookings/${planId}`, { headers: { Origin: new URL(page.url()).origin } });
    if (evidencePath) expect(existsSync(path.resolve(process.cwd(), evidencePath))).toBe(false);
  }
});
