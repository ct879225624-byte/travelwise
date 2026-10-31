import { randomUUID } from "node:crypto";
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
  expect(response.ok(), await response.text()).toBe(true); return response.json();
}

test("V1.3-B 快速导入显示原文、字段审核和移动/桌面布局", async ({ page }, info) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires isolated PostgreSQL"); test.setTimeout(120000); await login(page);
  const key = randomUUID(); const hotelName = `V1.3-B 测试酒店 ${key.slice(0, 8)}`;
  const plan = await mutate(page, "/api/personal/bookings", { hotelName, city: "上海", checkIn: "2027-03-10T00:00:00+08:00", checkOut: "2027-03-12T00:00:00+08:00", roomType: "标准大床房", guests: 2, breakfast: "含早", cancellationPolicy: "入住前一天可取消", currency: "CNY", idempotencyKey: key });
  const planId = plan.plan.id as string;
  try {
    await page.goto(`/booking/${planId}`);
    await page.getByRole("button", { name: "快速导入报价", exact: true }).click();
    const importText = `酒店名称：${hotelName}\n城市：上海\n渠道：官方直订\n入住日期：2027-03-10\n离店日期：2027-03-12\n入住人数：2\n房型：标准大床房\n床型：大床\n早餐：含早\n总价：CNY 600\n含税，费用已含\n取消：入住前一天可取消\n支付：预付`;
    const textareas = page.locator("textarea"); await textareas.first().fill(importText);
    await page.getByRole("button", { name: "开始识别", exact: true }).click();
    await expect(page.getByText("原文证据", { exact: true })).toBeVisible();
    expect(await page.locator("input").evaluateAll((items, expected) => items.some((item) => (item as HTMLInputElement).value === expected), hotelName)).toBe(true);
    await expect(page.getByText(/未识别字段/)).toBeVisible();
    const confirmations = page.locator('input[type="checkbox"]'); for (let index = 0; index < await confirmations.count(); index += 1) await confirmations.nth(index).check();
    await page.getByRole("button", { name: "确认并保存报价", exact: true }).click();
    await expect(page.getByText("已保存为正式报价，并保留导入证据。", { exact: true })).toBeVisible();
    await mkdir("docs/screenshots/v1.3-b", { recursive: true });
    await page.screenshot({ path: `docs/screenshots/v1.3-b/quick-import-${info.project.name}.png`, fullPage: true });
  } finally { await page.request.delete(`/api/personal/bookings/${planId}`, { headers: { Origin: new URL(page.url()).origin } }); }
});
