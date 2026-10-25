import { expect, test } from "@playwright/test";

test("SECURITY-PATCH production Server Actions reject cross-origin and oversized bodies", async ({ page, request }) => {
  test.skip(!process.env.SECURITY_STANDALONE_URL, "Requires an isolated production standalone server");
  await page.goto("/admin/login");
  await page.getByLabel("邮箱").fill("admin@test.travelwise.local");
  await page.getByLabel("密码").fill("TravelWiseTest!2026");
  const actionRequest = page.waitForRequest(req => req.method() === "POST" && new URL(req.url()).pathname === "/admin/login");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  const original = await actionRequest;
  await expect(page).toHaveURL(/\/admin$/);
  const actionId = original.headers()["next-action"];
  expect(actionId).toBeTruthy();
  const blocked = await request.post("/admin/login", {
    headers: { "next-action": actionId, "content-type": original.headers()["content-type"], origin: "https://attacker.invalid" },
    data: original.postDataBuffer()!,
  });
  // Next.js reports an invalid Server Action origin as a server error.
  expect(blocked.status()).toBe(500);
  const oversized = await request.post("/admin/login", {
    headers: { "next-action": actionId, "content-type": "text/plain;charset=UTF-8", origin: new URL(page.url()).origin },
    data: Buffer.alloc(1024 * 1024 + 1, "x"),
  });
  // The production RSC transport reports a 500; the logged cause has statusCode 413.
  expect(oversized.status()).toBe(500);
  expect(await oversized.text()).toContain('"digest"');
  expect((await request.get("/calculate/rates")).status()).toBe(200);
  expect((await request.get("/api/personal/summary")).status()).toBe(401);
});
