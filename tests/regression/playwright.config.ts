import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { defineConfig, devices } from "@playwright/test";
import base from "../../playwright.config";

// The regression run (pnpm test:regression): select.spec.ts chooses fixtures of past run numbers, then
// regression.spec.ts goes through the same journey once for each of them. It opens no run number and stores no result.
const ROOT = join(__dirname, "../..");
const OUTPUT = join(ROOT, "test-results", "regression"); // git-ignored, emptied by every run
export const SELECTION_FILE = join(OUTPUT, "selection.json");
// Every worker reads this config when it starts, after select.spec.ts has written the file (like pnpm test:run)
if (existsSync(SELECTION_FILE)) {
  process.env.TEST_RUN_FIXTURES = JSON.stringify(
    JSON.parse(readFileSync(SELECTION_FILE, "utf8")).fixtures
  );
}

export default defineConfig({
  ...base,
  testDir: __dirname,
  outputDir: OUTPUT,
  retries: 0, // a second try could not sign up the same user name again
  timeout: 2 * 60_000, // one journey takes about 8 seconds
  use: { ...base.use, actionTimeout: 15_000 }, // a button that stays off fails here, not after the whole time limit
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: join(ROOT, "playwright-report") }],
    [join(__dirname, "summary-reporter.ts")],
  ],
  projects: [
    { name: "select", testMatch: "select*.spec.ts" },
    {
      name: "regression",
      testMatch: "regression.spec.ts",
      dependencies: ["select"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: { ...base.webServer, command: "pnpm start", cwd: ROOT },
});
