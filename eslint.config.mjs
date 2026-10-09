import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", ".cache/**", "next-env.d.ts", "drizzle/meta/**", "playwright-report/**", "test-results/**"]),
  {
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{
        group: ["@/db/*", "@/modules/personal/*", "@/modules/admin/*"],
        message: "Pages use public module services; private/admin data has no unauthenticated UI access.",
      }] }],
    },
  },
]);
