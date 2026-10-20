import { spawn } from "node:child_process";
import setup from "../tests/e2e/db-setup";

// Playwright starts webServer before globalSetup. Prepare the fresh test DB
// before Next's readiness probe; never initialize the application database.
await setup();
const child = spawn(process.execPath, ["scripts/next.mjs", "dev", "--hostname", "127.0.0.1", "--port", "3100"], {
  stdio: "inherit", windowsHide: true,
  env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
});
child.on("error", () => { console.error("Unable to launch isolated PostgreSQL E2E server."); process.exitCode = 1; });
child.on("exit", (code) => { process.exitCode = code ?? 1; });
