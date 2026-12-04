import { expect, test } from "@playwright/test";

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
