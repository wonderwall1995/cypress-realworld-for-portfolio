/**
 * Watches a numbered run (pnpm test:run): sends the start of every test, then its result and the tools it called (both
 * are signals too), and block when the run is stopped midway. Sending never holds a test up.
 * The normal end is told by finisher.spec.ts, because a server that Playwright started is already down here.
 * Playwright's own reporter feature; it talks only to the number server.
 */
import { existsSync, readFileSync, rmSync } from "fs";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { TEST_RESULTS_FILE, TEST_RUN_FILE } from "../playwright.config";
import { keepResult, post, resultOf, sendResult, startOf } from "./test-run-results";

const runNumber = (): number | undefined =>
  existsSync(TEST_RUN_FILE) ? JSON.parse(readFileSync(TEST_RUN_FILE, "utf8")).runNo : undefined;

class TestRunReporter implements Reporter {
  onBegin() {
    // the number of an older run must never be changed by this one
    rmSync(TEST_RUN_FILE, { force: true });
    rmSync(TEST_RESULTS_FILE, { force: true });
  }

  onTestBegin(test: TestCase, result: TestResult) {
    const runNo = runNumber();
    const start = runNo !== undefined && startOf(test, result);
    if (start) void post(`/${runNo}/starts`, start);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const runNo = runNumber();
    if (runNo === undefined) return;
    const outcome = resultOf(test, result);
    if (!outcome) return void post(`/${runNo}/signal`, { platform: "web" });
    keepResult(outcome); // kept before it is sent: the finisher sends what did not arrive
    void sendResult(runNo, outcome);
  }

  async onEnd(result: FullResult) {
    const runNo = runNumber();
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
