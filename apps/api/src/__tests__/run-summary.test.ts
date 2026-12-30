// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import prisma from "../prisma";
import { getRunSummary } from "../run-summary";
import { FIXTURE_RULES } from "../test-fixture-rules";
import { recordResult, recordStart } from "../test-result-db";
import { changeRuns, reportRun, SIGNAL_LIMIT_MS, startRun } from "../test-run-db";
import { emptyTestSchema } from "./db-setup/emptyTestSchema";

beforeEach(emptyTestSchema);
afterAll(async () => {
  await emptyTestSchema();
  await prisma.$disconnect();
});

const clean = { testCommit: "abc1234", testDirty: false };
const start = (code = clean) => startRun("web", "chrome", "s".repeat(40), new Date(), code);
const test = (testCase: string) => ({
  testCase,
  name: testCase,
  file: `${testCase}.spec.ts`,
  startedAt: "2026-12-30T01:00:00.000Z",
});
const done = (testCase: string, status: "passed" | "failed" = "passed") =>
  recordResult(1, "web", { ...test(testCase), status, durationMs: 5 });
const all = async (bad?: string) => {
  for (const label of Object.keys(FIXTURE_RULES))
    await done(label, label === bad ? "failed" : "passed");
};
const summary = async () => (await getRunSummary(10))[0];

describe("start of a test", () => {
  it("is one row that the result fills; a late start changes nothing", async () => {
    await start();
    expect(await recordStart(1, "web", test("deposit"))).toEqual({ stored: 1 });
    expect(await done("deposit")).toEqual({ stored: 1 });
    expect(await recordStart(1, "web", test("deposit"))).toEqual({ stored: 0 });
    expect(await done("deposit")).toEqual({ stored: 0 });
    expect(await prisma.webTestRecord.findMany()).toMatchObject([{ status: "passed" }]);
  });
});

describe("success or failure of a run", () => {
  it("success: all passed, committed test code, one server", async () => {
    await start();
    expect(await summary()).toMatchObject({ success: false, reason: "running" });
    await all();
    await reportRun(1, "web", "finish");
    expect(await summary()).toMatchObject({ success: true, reason: null, tests: 10, passed: 10 });
  });

  it("failed: every test is still there", async () => {
    await start();
    await all("deposit");
    await reportRun(1, "web", "finish");
    expect(await summary()).toMatchObject({
      success: false,
      reason: "failed",
      passed: 9,
      failed: 1,
    });
  });

  it("interrupted, also when it was silent for too long: the open test shows where", async () => {
    await start();
    await recordStart(1, "web", test("auth"));
    await changeRuns(new Date(Date.now() + SIGNAL_LIMIT_MS + 60_000), async () => undefined);
    expect(await summary()).toMatchObject({
      status: "blocked",
      reason: "interrupted",
      unfinished: 1,
    });
  });

  it("passed with uncommitted test code is not a success", async () => {
    await start({ ...clean, testDirty: true });
    await all();
    await reportRun(1, "web", "finish");
    expect(await summary()).toMatchObject({ result: "passed", success: false });
  });
});
