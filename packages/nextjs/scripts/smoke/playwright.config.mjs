import { fileURLToPath } from "node:url";
import { defineConfig } from "playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: ".",
  testMatch: ["public.spec.mjs", "morpho-repay.spec.mjs", ...(process.env.COMPARE_LIVE_HOMEPAGE === "1" ? ["homepage-comparison.spec.mjs"] : [])],
  outputDir: "../../.next/browser-smoke",
  workers: 1,
  reporter: "line",
  use: { browserName: "chromium", baseURL, serviceWorkers: "block" },
  webServer: {
    command: "yarn serve --hostname 127.0.0.1 --port 4173",
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    url: baseURL,
    timeout: 90_000,
    reuseExistingServer: false,
  },
});
