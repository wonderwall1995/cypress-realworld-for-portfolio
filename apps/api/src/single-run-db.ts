/**
 * Single runs ("pnpm test": a part or all, no run number). Their tests are stored like those of a numbered run
 * (recordStart and recordResult in test-result-db.ts). Success or failure: the view testrecord.run_summary.
 */
import { ReportResult, TestPlatform } from "@prisma/client";
import { DbClient } from "./prisma";
import { HttpError } from "./http-error";
import { changeRuns, RunCode, serverVersionNow } from "./test-run-db";
import { useVersion } from "./test-version-db";

const runsOf = (tx: DbClient, platform: TestPlatform) =>
  platform === "web" ? tx.webSingleRun : (tx.appSingleRun as unknown as typeof tx.webSingleRun);

export const startSingleRun = (
  platform: TestPlatform,
  device: string | undefined,
  { testCommit, testDirty, target, targetVersion }: RunCode = {},
  now = new Date()
): Promise<{ id: number }> =>
  changeRuns(now, async (tx) => {
    const server = await serverVersionNow(tx, now);
    const used = await useVersion(tx, platform, targetVersion, target, now);
    const { id } = await runsOf(tx, platform).create({
      data: {
        device,
        startedAt: now,
        lastSignalAt: now,
        serverVersion: server.version,
        targetVersion: used.version,
        testCommit,
        testDirty,
      },
    });
    return { id };
  });

/**
 * blocked: told so, or a test that was planned or started has no result (the run was stopped midway).
 * Otherwise a test or a tool of the last try that failed, or no test at all, makes it failed.
 */
const resultOfRun = async (
  tx: DbClient,
  platform: TestPlatform,
  singleRunId: number,
  planned: number | undefined
): Promise<ReportResult> => {
  const records =
    platform === "web"
      ? tx.webSingleRecord
      : (tx.appSingleRecord as unknown as typeof tx.webSingleRecord);
  const rows = await records.findMany({
    where: { singleRunId },
    orderBy: [{ attempt: "asc" }, { id: "asc" }],
  });
  const lastTry = new Map<string, (typeof rows)[number]>();
  for (const row of rows) if (row.kind === "spec") lastTry.set(`${row.testCase}/${row.name}`, row);
  const specs = [...lastTry.values()];
  if (specs.some((row) => row.status === "running") || specs.length < (planned ?? 0)) {
    return "blocked";
  }
  const counted = new Set(specs.map((row) => row.id));
  const failed = rows.some((row) => row.status === "failed" && counted.has(row.parentId ?? row.id));
  return failed || !specs.some((row) => row.status === "passed") ? "failed" : "passed";
};

export const endSingleRun = async (
  id: number,
  platform: TestPlatform,
  event: "finish" | "block",
  planned?: number,
  now = new Date()
): Promise<{ result: ReportResult }> => {
  const answer = await changeRuns(now, async (tx) => {
    const run = await runsOf(tx, platform).findUnique({ where: { id } });
    if (!run) return new HttpError(404, "this single run does not exist");
    if (run.status !== "running") {
      return new HttpError(409, `this run is not running any more (${run.status})`);
    }
    const result = event === "block" ? "blocked" : await resultOfRun(tx, platform, id, planned);
    const server = await serverVersionNow(tx, now);
    await runsOf(tx, platform).update({
      where: { id },
      data: {
        status: result === "blocked" ? "blocked" : "finished",
        result,
        serverVersionEnd: server.version,
        lastSignalAt: now,
        finishedAt: now,
      },
    });
    return { result };
  });
  if (answer instanceof HttpError) throw answer;
  return answer;
};
