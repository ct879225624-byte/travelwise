import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Use only an explicitly started, isolated local standalone server.
const baseURL = process.env.SECURITY_STANDALONE_URL;
if (!baseURL || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseURL).hostname)) {
  throw new Error("SECURITY_STANDALONE_URL must identify a local acceptance server.");
}
if (!process.env.TEST_DATABASE_URL) throw new Error("An isolated test database is required.");

export default defineConfig({ ...base,
  webServer: undefined,
  outputDir: "test-results/security-standalone",
  testMatch: ["admin.spec.ts", "phase4.spec.ts", "phase6a.spec.ts", "security-patch.spec.ts"],
  grep: /未登录管理写入|管理员可创建草稿|房价计算器显示|优惠叠加未知|活动回报区分|PHASE6A FLOW-A|真实登录 Cookie|SECURITY-PATCH/,
  use: { ...base.use, baseURL },
});
