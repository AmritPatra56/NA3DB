// End-to-end tests in a real browser (10.21): `npm run e2e`, or deploy/check.sh before a merge.
// They run against the local 1,489-entry database, read only, on a server of their own.
import { defineConfig } from "@playwright/test";

const PORT = 4100;
const ENV = process.env.NA3DB_ENV ?? "../interface/.env";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { browserName: "chromium", viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: `node --env-file=${ENV} server.js`,
    env: { PORT: String(PORT), VIEWER_DIR: process.env.VIEWER_DIR ?? "../interface/viewer" },
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
