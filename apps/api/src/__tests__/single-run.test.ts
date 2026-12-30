// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import prisma from "../prisma";
import { getRunSummary } from "../run-summary";
import { endSingleRun, startSingleRun } from "../single-run-db";
import { recordResult, recordStart } from "../test-result-db";
import { changeRuns, reportRun, SIGNAL_LIMIT_MS, startRun } from "../test-run-db";
import { emptyTestSchema } from "./db-setup/emptyTestSchema";

beforeEach(emptyTestSchema);
afterAll(async () => {
  await emptyTestSchema();
  await prisma.$disconnect();
});

const clean = { testCommit: "abc1234", testDirty: false, target: "a".repeat(16), targetVersion: "0.107" };
const test = (name: string) => ({
  testCase: "deposit",
  name,
  file: "002-deposit.spec.ts",
  startedAt: "2026-12-30T01:00:00.000Z",
});
const done = (name: string, status: "passed" | "failed") => ({ ...test(name), status, durationMs: 5 });
const summary = async () => {
  const [run] = await getRunSummary(10);
  return run;
};

describe("start of a test", () => {
  it("is one row that the result fills; a late start changes nothing", async () => {
    const { id } = await startSingleRun("web", "chrome", clean);
    const ref = { singleId: id };
    expect(await recordStart(ref, "web", test("one"))).toEqual({ stored: 1 });
    expect(await recordResult(ref, "web", done("one", "passed"))).toEqual({ stored: 1 });
    expect(await recordStart(ref, "web", test("one"))).toEqual({ stored: 0 });
    expect(await recordResult(ref, "web", done("one", "passed"))).toEqual({ stored: 0 });
    expect(await prisma.webSingleRecord.findMany()).toMatchObject([{ status: "passed" }]);
    expect(await prisma.appSingleRecord.count()).toBe(0);
  });
});

describe("success or failure of a run", () => {
  const run = async (code = clean) => ({ singleId: (await startSingleRun("web", "chrome", code)).id });

  it("success: all passed, committed test code, one server", async () => {
    const ref = await run();
    await recordResult(ref, "web", done("one", "passed"));
    expect(await endSingleRun(ref.singleId, "web", "finish", 1)).toEqual({ result: "passed" });
    expect(await summary()).toMatchObject({ runType: "single", success: true, reason: null, tests: 1 });
  });

  it("failed: every test is still there", async () => {
    const ref = await run();
    await recordResult(ref, "web", done("one", "passed"));
    await recordResult(ref, "web", done("two", "failed"));
    await endSingleRun(ref.singleId, "web", "finish", 2);
    expect(await summary()).toMatchObject({ success: false, reason: "failed", passed: 1, failed: 1 });
  });

  it("interrupted: a started test without a result, or a planned test that never started", async () => {
    const open = await run();
    await recordStart(open, "web", test("one"));
    expect(await endSingleRun(open.singleId, "web", "finish", 1)).toEqual({ result: "blocked" });
    expect(await summary()).toMatchObject({ reason: "interrupted", unfinished: 1 });
    const short = await run();
    await recordResult(short, "web", done("one", "passed"));
    expect(await endSingleRun(short.singleId, "web", "finish", 2)).toEqual({ result: "blocked" });
  });

  it("passed with uncommitted test code is not a success", async () => {
    const ref = await run({ ...clean, testDirty: true });
    await recordResult(ref, "web", done("one", "passed"));
    await endSingleRun(ref.singleId, "web", "finish", 1);
    expect(await summary()).toMatchObject({ result: "passed", success: false });
  });

  it("a silent run is blocked, single and numbered, after the limit", async () => {
    await run();
    await startRun("web", undefined, "s".repeat(40), new Date(), clean);
    const later = (ms: number) => changeRuns(new Date(Date.now() + ms), async () => undefined);
    await later(SIGNAL_LIMIT_MS - 60_000);
    expect((await getRunSummary(10)).map((row) => row.status)).toEqual(["running", "running"]);
    await later(SIGNAL_LIMIT_MS + 60_000);
    expect((await getRunSummary(10)).map((row) => row.reason)).toEqual(["interrupted", "interrupted"]);
  });

  it("a numbered run is in the same view", async () => {
    await startRun("app", undefined, "s".repeat(40), new Date(), clean);
    await recordStart({ runNo: 1 }, "app", test("one"));
    await recordResult(1, "app", done("one", "passed"));
    await reportRun(1, "app", "finish");
    // one test of the list of expected tests: the run has left some out, so it has failed
    expect(await summary()).toMatchObject({ platform: "app", runType: "numbered", reason: "failed", passed: 1 });
  });
});
