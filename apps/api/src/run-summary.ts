import prisma from "./prisma";

export const SUMMARY_COLUMNS = [
  "platform",
  "runNo",
  "device",
  "status",
  "result",
  "success",
  "reason",
  "tests",
  "passed",
  "failed",
  "unfinished",
  "startedAt",
  "finishedAt",
];

/** One row for every numbered run, newest first (the view testrecord.run_summary). */
export const getRunSummary = (limit: number) =>
  prisma.$queryRaw<Record<string, unknown>[]>`
    SELECT platform, run_no AS "runNo", device, status, result, success, reason,
      tests, passed, failed, unfinished, started_at AS "startedAt", finished_at AS "finishedAt"
    FROM testrecord.run_summary ORDER BY started_at DESC LIMIT ${limit}`;
