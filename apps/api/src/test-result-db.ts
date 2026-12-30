/**
 * Results of a numbered run (testrecord.web_test_record, app_test_record): one row for a test (kind "spec") and one for every tool it
 * called (common, api, fixture). The rules are in docs/fixture-prisma-guide.md 3.11 and 3.17.
 *
 * A runner may send the same result again (the answer can get lost): it is stored only once. The same test of the
 * same number, platform and attempt that started at the same moment is the same result.
 */
import { CodeKind, CodeResultStatus, TestPlatform } from "@prisma/client";
import prisma, { DbClient } from "./prisma";
import { HttpError } from "./http-error";
import { recordsOf } from "./test-report-db";
import { changeRuns } from "./test-run-db";

export const MAX_ERROR_LENGTH = 300;
export const MAX_STEPS = 300;

interface CodeOutcome {
  name: string;
  file: string;
  status: Exclude<CodeResultStatus, "running">;
  startedAt: string; // ISO
  durationMs: number;
  errorMessage?: string | null;
}

export interface TestOutcome extends CodeOutcome {
  testCase: string;
  attempt?: number;
  steps?: (CodeOutcome & { kind: Exclude<CodeKind, "spec"> })[];
}

// The colours that a terminal shows (ESC [ ... m) and other invisible characters
const COLOURS = /\p{Cc}\[[0-9;]*m/gu;
const INVISIBLE = /\p{Cc}/gu;

/** Only the first line, short: every table is shown in the DB tab of the demo, and the rest of an error can hold values. */
export const shortError = (message: string | null | undefined): string | null => {
  const first = (message ?? "").replace(COLOURS, "").trim().split("\n")[0];
  return first.replace(INVISIBLE, " ").trim().slice(0, MAX_ERROR_LENGTH) || null;
};

const rowOf = (outcome: CodeOutcome) => ({
  name: outcome.name,
  file: outcome.file,
  status: outcome.status,
  startedAt: new Date(outcome.startedAt),
  durationMs: outcome.durationMs,
  errorMessage: outcome.status === "failed" ? shortError(outcome.errorMessage) : null,
});

/** A numbered run, or a single run ("pnpm test") which has an id of its own. */
export type RunRef = { runNo: number } | { singleId: number };

/** Where the rows of a run are, inside a change that holds the lock. */
const openRun = async (tx: DbClient, platform: TestPlatform, ref: RunRef, now: Date) => {
  if ("runNo" in ref) {
    const where = { runNo_platform: { runNo: ref.runNo, platform } };
    const run = await tx.runProgress.findUnique({ where });
    return (
      run && {
        status: run.status,
        records: recordsOf(tx, platform),
        key: { runNo: ref.runNo },
        signal: () => tx.runProgress.update({ where, data: { lastSignalAt: now } }),
      }
    );
  }
  // the four single-run tables have one shape per kind, so the rest of the code sees one type
  const runs = platform === "web" ? tx.webSingleRun : (tx.appSingleRun as any);
  const where = { id: ref.singleId };
  const run = await runs.findUnique({ where });
  return (
    run && {
      status: run.status as string,
      records: (platform === "web" ? tx.webSingleRecord : tx.appSingleRecord) as any,
      key: { singleRunId: ref.singleId },
      signal: () => runs.update({ where, data: { lastSignalAt: now } }),
    }
  );
};

const NOT_STARTED = "this platform has not started this run";
const notRunning = (status: string) =>
  new HttpError(409, `this run is not running any more (${status})`);

export type TestStart = Pick<TestOutcome, "testCase" | "name" | "file" | "attempt" | "startedAt">;

/** "This test has started": a row without a result yet. A start that comes after its result changes nothing. */
export const recordStart = async (
  ref: RunRef,
  platform: TestPlatform,
  test: TestStart,
  now = new Date()
): Promise<{ stored: number }> => {
  const answer = await changeRuns(now, async (tx) => {
    const run = await openRun(tx, platform, ref, now);
    if (!run) return new HttpError(404, NOT_STARTED);
    const { testCase, name, file } = test;
    const attempt = test.attempt ?? 1;
    const row = { ...run.key, kind: "spec" as const, testCase, name, attempt };
    if (await run.records.findFirst({ where: row })) return { stored: 0 };
    if (run.status !== "running") return notRunning(run.status);
    await run.records.create({
      data: {
        ...row,
        file,
        status: "running",
        startedAt: new Date(test.startedAt),
        durationMs: 0,
      },
    });
    await run.signal();
    return { stored: 1 };
  });
  if (answer instanceof HttpError) throw answer;
  return answer;
};

/**
 * Stores one test and the tools it called: fills the row of its start, or makes the row when no start came.
 * It is a signal too (the run is alive). Returns how many rows were written: 0 when this result was stored before.
 */
export const recordResult = async (
  ref: number | RunRef,
  platform: TestPlatform,
  outcome: TestOutcome,
  now = new Date()
): Promise<{ stored: number }> => {
  // the answer is returned, not thrown, so that blocking the dead runs is saved also when the result is refused
  const answer = await changeRuns(now, async (tx) => {
    const run = await openRun(tx, platform, typeof ref === "number" ? { runNo: ref } : ref, now);
    if (!run) return new HttpError(404, NOT_STARTED);

    const spec = {
      ...run.key,
      kind: "spec" as const,
      testCase: outcome.testCase,
      attempt: outcome.attempt ?? 1,
      ...rowOf(outcome),
    };
    const { kind, testCase, name, attempt, startedAt } = spec;
    const test = { ...run.key, kind, testCase, name, attempt };
    const started = await run.records.findFirst({ where: { ...test, status: "running" } });
    if (!started && (await run.records.findFirst({ where: { ...test, startedAt } }))) {
      return { stored: 0 }; // sent again: also fine when the run has ended in the meantime
    }
    if (run.status !== "running") return notRunning(run.status);

    const { id: parentId } = started
      ? await run.records.update({ where: { id: started.id }, data: spec })
      : await run.records.create({ data: spec });
    const steps = outcome.steps ?? [];
    await run.records.createMany({
      data: steps.map((step) => ({
        ...run.key,
        kind: step.kind,
        testCase,
        attempt,
        parentId,
        ...rowOf(step),
      })),
    });
    await run.signal();
    return { stored: 1 + steps.length };
  });
  if (answer instanceof HttpError) throw answer;
  return answer;
};

/** Every result of a number: the Web's, then the App's, each in the order they were stored. */
export const getRunResults = async (runNo: number) => {
  if (!(await prisma.testFixture.findUnique({ where: { runNo } }))) {
    throw new HttpError(404, "this run number does not exist");
  }
  const read = async (platform: TestPlatform) => {
    const rows = await recordsOf(prisma, platform).findMany({
      where: { runNo },
      orderBy: { id: "asc" },
    });
    return rows.map((row) => ({ ...row, platform }));
  };
  return [...(await read("web")), ...(await read("app"))];
};
