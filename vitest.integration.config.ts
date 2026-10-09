import { mergeConfig, defineConfig } from "vitest/config";
import unit from "./vitest.config";

export default mergeConfig(unit, defineConfig({
  test: { include: ["tests/integration/**/*.test.ts"], testTimeout: 15000, hookTimeout: 15000, fileParallelism: false },
}));
