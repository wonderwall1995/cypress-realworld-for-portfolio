import { expect, test } from "@playwright/test";
import { partitionsOf } from "../../apps/api/src/test-fixture-rules";
import { ALL_PARTITIONS, partitionsIn, PastRun, Pick, selectFixtures } from "./select-fixtures";

// 고르는 규칙의 시험. 화면과 서버를 쓰지 않는다
const run = (runNo: number, result: PastRun["result"], server = "0.2"): PastRun => ({
  runNo,
  result,
  versions: { server, target: "0.106" },
  values: Object.fromEntries(
    Object.entries(partitionsOf(runNo, "A")).map(([kind, name]) => [
      `A.partition.${kind}`,
      String(name),
    ])
  ),
});
const NOW = { server: null, target: "0.106" };
const numbers = (picks: Record<string, Pick>) =>
  Object.values(picks).map((pick) => ("run" in pick ? pick.run.runNo : null));

test("규칙: 최근 성공, 최근 실패, 버전이 바뀌기 직전을 고르고, 남은 자리로 안 나온 구간을 채운다", () => {
  const runs = [run(9, "passed"), run(8, "passed"), run(7, "failed"), run(6, "passed", "0.1")];
  runs.push(run(5, "failed", "0.1"), run(4, "passed", "0.1"));
  const picks = selectFixtures(runs, NOW, []);
  expect(numbers(picks).slice(0, 3)).toEqual([9, 7, 6]);

  const covered = new Set(
    Object.values(picks).flatMap((pick) => ("run" in pick ? partitionsIn(pick.run.values) : []))
  );
  expect([...covered].sort()).toEqual([...ALL_PARTITIONS].sort());
});

test("규칙: 같은 번호를 두 번 돌리지 않고, 새로 채울 구간이 없으면 돌리지 않는다", () => {
  // 6번은 버전이 바뀌기 직전이면서 최근 실패다
  const picks = selectFixtures([run(7, "passed"), run(6, "failed", "0.1")], NOW, ALL_PARTITIONS);
  expect(numbers(picks)).toEqual([7, 6, null, null, null]);
});

test("규칙: 새 버전으로 아직 돌지 않았으면 가장 최신 번호가 버전이 바뀌기 직전이다", () => {
  const picks = selectFixtures([run(7, "failed")], { server: null, target: "0.107" }, []);
  expect(picks.passed).toEqual({ skipped: "성공한 번호가 없다" });
  expect(picks.beforeVersion).toEqual({
    skipped: '7번은 "최근에 실패한 번호의 값"에서 이미 확인한다',
  });
});

test("규칙: 기록이 없으면 지난 번호를 하나도 고르지 않는다", () => {
  expect(numbers(selectFixtures([], NOW, []))).toEqual([null, null, null, null, null]);
});
