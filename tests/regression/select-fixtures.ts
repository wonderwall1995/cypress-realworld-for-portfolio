/**
 * 리그레션에 쓸 지난 실행 번호를 고르는 규칙. 서버도 화면도 다루지 않는다 (시험: select-fixtures.spec.ts).
 * 적은 번호로 많이 확인하는 것이 목적이다.
 *   1) 뜻이 있는 번호: 최근 성공, 최근 실패, 마지막 버전이 기록되기 직전
 *   2) 남은 자리: 아직 안 나온 값의 구간을 가장 많이 채우는 번호. 새로 채울 구간이 없으면 돌리지 않는다
 */
import {
  ACCOUNT_LENGTHS,
  NAME_PARTITIONS,
  PHONE_PARTITIONS,
  USERNAME_PARTITIONS,
} from "../../apps/api/src/test-fixture-rules";
import type { LabelFixtures } from "../e2e/fixture/run-fixtures";

/** 자리의 이름과 순서. 자리 하나가 테스트 하나다 */
export const SLOTS = {
  fresh: "새로 만든 값",
  passed: "최근에 성공한 번호의 값",
  failed: "최근에 실패한 번호의 값",
  beforeVersion: "버전이 바뀌기 직전 번호의 값",
  partition1: "안 나온 구간을 채우는 번호의 값 (1)",
  partition2: "안 나온 구간을 채우는 번호의 값 (2)",
} as const;
export type Slot = keyof typeof SLOTS;

export interface Versions {
  server: string | null;
  target: string | null;
}
export interface PastRun {
  runNo: number;
  result: "passed" | "failed";
  versions: Versions;
  values: LabelFixtures;
}
export type Pick = { run: PastRun } | { skipped: string };

/** 값의 구간 모두. 예: "username:korean", "accountLength:9" */
export const ALL_PARTITIONS = Object.entries({
  username: USERNAME_PARTITIONS,
  name: NAME_PARTITIONS,
  phone: PHONE_PARTITIONS,
  accountLength: ACCOUNT_LENGTHS,
}).flatMap(([kind, names]) => names.map((name) => `${kind}:${name}`));

/** 화면에서 움직이는 사람(A)의 값이 속한 구간 */
export const partitionsIn = (values: LabelFixtures) =>
  ["username", "name", "phone", "accountLength"].map(
    (kind) => `${kind}:${values[`A.partition.${kind}`]}`
  );

// 한쪽을 모르면(null) 바뀌었다고 하지 않는다
const changed = (one: string | null, other: string | null) =>
  one !== null && other !== null && one !== other;

/** runs: 끝까지 돈 번호, 최신부터. now: 지금의 버전 (모르는 쪽은 null) */
export const selectFixtures = (
  runs: PastRun[],
  now: Versions,
  freshPartitions: string[]
): Record<Exclude<Slot, "fresh">, Pick> => {
  const used = new Map<number, string>();
  const covered = new Set(freshPartitions);

  const take = (slot: Slot, run: PastRun | undefined, missing: string): Pick => {
    if (!run) return { skipped: missing };
    const before = used.get(run.runNo);
    if (before) return { skipped: `${run.runNo}번은 "${before}"에서 이미 확인한다` };
    used.set(run.runNo, SLOTS[slot]);
    partitionsIn(run.values).forEach((partition) => covered.add(partition));
    return { run };
  };
  const mostNew = () => {
    const gain = (run: PastRun) => partitionsIn(run.values).filter((p) => !covered.has(p)).length;
    const best = runs.reduce<PastRun | undefined>(
      (top, run) => (gain(run) > (top ? gain(top) : 0) ? run : top), // 같으면 최신 번호가 남는다
      undefined
    );
    return best;
  };

  // 적은 순서대로 고른다: 뒤의 자리는 앞에서 고른 번호를 안다
  const server = now.server ?? runs[0]?.versions.server ?? null;
  const target = now.target ?? runs[0]?.versions.target ?? null;
  return {
    passed: take(
      "passed",
      runs.find((run) => run.result === "passed"),
      "성공한 번호가 없다"
    ),
    failed: take(
      "failed",
      runs.find((run) => run.result === "failed"),
      "실패한 번호가 없다"
    ),
    beforeVersion: take(
      "beforeVersion",
      runs.find(
        ({ versions }) => changed(versions.server, server) || changed(versions.target, target)
      ),
      "버전이 바뀌기 전의 번호가 없다"
    ),
    partition1: take("partition1", mostNew(), "더 채울 구간이 없다"),
    partition2: take("partition2", mostNew(), "더 채울 구간이 없다"),
  };
};
