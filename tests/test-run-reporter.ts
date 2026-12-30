/**
 * Watches a run: sends the start of every test, then its result and the tools it called (both are signals too),
 * and block when a numbered run is stopped midway. Sending never holds a test up.
 * The end is told by finisher.spec.ts (numbered) or single-run-teardown.ts (single), because a server that
 * Playwright started is already down here.
 * Playwright's own reporter feature; it talks only to the number server.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { dirname } from "path";
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";
import { SINGLE_PLAN_FILE, TEST_RESULTS_FILE, TEST_RUN_FILE } from "../playwright.config";
import { keepResult, labelOf, post, resultOf, runPath, sendResult, startOf } from "./test-run-results";

const runNumber = (): number | undefined =>
  existsSync(TEST_RUN_FILE) ? JSON.parse(readFileSync(TEST_RUN_FILE, "utf8")).runNo : undefined;

class TestRunReporter implements Reporter {
  onBegin(_config: FullConfig, suite: Suite) {
    // the number of an older run must never be changed by this one
    if (process.env.TEST_RUN === "1") rmSync(TEST_RUN_FILE, { force: true });
    rmSync(TEST_RESULTS_FILE, { force: true });
    const planned = suite.allTests().filter((test) => labelOf(test.location.file)).length;
    mkdirSync(dirname(SINGLE_PLAN_FILE), { recursive: true });
    writeFileSync(SINGLE_PLAN_FILE, JSON.stringify({ planned }));
  }

  onTestBegin(test: TestCase, result: TestResult) {
    const path = runPath();
    const start = path && startOf(test, result);
    if (start) void post(`${path}/starts`, start);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const path = runPath();
    if (path === undefined) return;
    const outcome = resultOf(test, result);
    if (!outcome) {
      if (process.env.TEST_RUN === "1") void post(`${path}/signal`, { platform: "web" });
      return;
    }
    keepResult(outcome); // kept before it is sent: the finisher or the teardown sends what did not arrive
    void sendResult(path, outcome);
  }

  async onEnd(result: FullResult) {
    if (process.env.TEST_RUN !== "1") return;
    const runNo = existsSync(TEST_RUN_FILE)
      ? JSON.parse(readFileSync(TEST_RUN_FILE, "utf8")).runNo
      : undefined;
    if (runNo === undefined) return console.log("[test run] no run number");

    const stopped = result.status === "interrupted" || result.status === "timedout";
    if (!stopped) return console.log(`[test run] number ${runNo}, ${result.status}`);
    const sent = await post(`/${runNo}/block`, { platform: "web" });
    console.log(
      `[test run] number ${runNo} was stopped: ${sent ? "blocked" : "the server blocks it 15 minutes after the last signal"}`
    );
  }

  printsToStdio() {
    return false;
  }
}

export default TestRunReporter;
