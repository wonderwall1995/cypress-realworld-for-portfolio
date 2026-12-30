import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "fs";
import { dirname } from "path";
import { TEST_RUN_SERVER } from "../../playwright.config";
import {
  FIXTURE_RULES,
  makeFixturePeople,
  makeFixtureValues,
} from "../../apps/api/src/test-fixture-rules";
import { randomUser } from "../e2e/fixture/random-user";
import type { LabelFixtures } from "../e2e/fixture/run-fixtures";
import { runCode } from "../test-run-code";
import { SELECTION_FILE } from "./playwright.config";
import { ALL_PARTITIONS, partitionsIn, PastRun, selectFixtures, Slot } from "./select-fixtures";

const LATEST = 40; // 최신 번호 이만큼에서 고른다

// 번호 하나의 값을 이름표 구분 없이 한 벌로 모은다. 리그레션은 한 흐름에서 모든 값을 쓴다
const inOneSet = (fixtures: Record<string, LabelFixtures>): LabelFixtures =>
  Object.assign({}, ...Object.values(fixtures));

// 번호가 없는 새 값 한 벌. 서버와 같은 규칙으로 만든다 (runNo 는 값의 구간만 정한다)
const freshValues = (runNo: number): LabelFixtures => {
  const values: LabelFixtures = {};
  for (const row of makeFixturePeople(runNo)) {
    const person = {
      usernameBase: row.usernameBase,
      firstName: row.firstName,
      lastName: row.lastName,
      phoneNumber: row.phoneNumber,
      bankName: row.bankName,
      accountNumber: row.accountNumber,
      "partition.username": row.partitionUsername,
      "partition.name": row.partitionName,
      "partition.phone": row.partitionPhone,
      "partition.accountLength": String(row.partitionAccountLength),
      password: randomUser().password,
    };
    for (const [item, value] of Object.entries(person)) values[`${row.person}.${item}`] = value;
  }
  const made = makeFixtureValues();
  for (const rule of Object.values(FIXTURE_RULES)) {
    for (const [item, column] of Object.entries(rule.values ?? {})) {
      values[item] = String(made[column]);
    }
  }
  return values;
};

// 지난 유저는 지우지 않으므로 같은 아이디로 다시 가입할 수 없다. 뒤에 이번 실행의 표시를 붙인다
const mark = `r${Date.now().toString(36)}`;
const withNewUsernames = (values: LabelFixtures): LabelFixtures => ({
  ...values,
  ...Object.fromEntries(
    ["A", "B", "C"].map((who) => [`${who}.username`, values[`${who}.usernameBase`] + mark])
  ),
});

test("select: 지난 실행 기록에서 리그레션에 쓸 Fixture를 고른다", async ({ request }) => {
  const read = async (path: string) => {
    const response = await request.get(`${TEST_RUN_SERVER}/api/testRuns${path}`, {
      headers: { Authorization: `Bearer ${process.env.TEST_RUN_SECRET ?? ""}` },
    });
    expect(response.status(), `GET /testRuns${path} (TEST_RUN_SECRET 을 확인한다)`).toBe(200);
    return response.json();
  };

  // 1) 기록: Web으로 끝까지 돈 번호와 그때의 버전
  const { runs: summary } = await read("/summary");
  const { runs: numbers } = await read("");
  const versionsOf = (runNo: number) => {
    const { platformRuns } = numbers.find((one: { runNo: number }) => one.runNo === runNo);
    const web = platformRuns.find((one: { platform: string }) => one.platform === "web");
    return { server: web.serverVersion, target: web.targetVersion };
  };
  const ended = summary.filter(
    (one: { platform: string; result: string }) =>
      one.platform === "web" && ["passed", "failed"].includes(one.result)
  );

  // 2) 값: 규칙이 나중에 더해져 값이 모자란 옛 번호는 뺀다
  const fresh = freshValues((numbers[0]?.runNo ?? 0) + 1);
  const needed = Object.keys(fresh);
  const past: PastRun[] = [];
  for (const { runNo, result } of ended.slice(0, LATEST)) {
    const values = inOneSet((await read(`/${runNo}/fixtures?platform=web`)).fixtures);
    if (needed.every((item) => item in values)) {
      past.push({ runNo, result, versions: versionsOf(runNo), values });
    }
  }

  // 3) 고른다
  const picks = selectFixtures(
    past,
    { server: null, target: runCode().targetVersion ?? null },
    partitionsIn(fresh)
  );

  // 4) 실패했던 번호는 어느 테스트가 실패했는지도 적어 둔다
  const failedTests: string[] = [];
  if ("run" in picks.failed) {
    const { results } = await read(`/${picks.failed.run.runNo}/results`);
    for (const { platform, kind, status, testCase } of results) {
      if (platform === "web" && kind === "spec" && status === "failed") failedTests.push(testCase);
    }
  }

  // 5) 적는다. 비밀번호가 들어 있으므로 출력하지 않는다 (Git에서 빠지는 폴더다)
  const slots: Partial<Record<Slot, object>> = { fresh: {} };
  const fixtures: Partial<Record<Slot, LabelFixtures>> = { fresh: withNewUsernames(fresh) };
  for (const [slot, pick] of Object.entries(picks) as [Slot, (typeof picks)["passed"]][]) {
    if ("run" in pick) {
      const { runNo, result, versions, values } = pick.run;
      slots[slot] = { runNo, result, versions, ...(slot === "failed" ? { failedTests } : {}) };
      fixtures[slot] = withNewUsernames(values);
    } else slots[slot] = pick;
  }
  const covered = new Set(Object.values(fixtures).flatMap(partitionsIn)).size;
  mkdirSync(dirname(SELECTION_FILE), { recursive: true });
  writeFileSync(
    SELECTION_FILE,
    JSON.stringify({
      slots,
      fixtures,
      covered: `${covered}/${ALL_PARTITIONS.length}`,
      candidates: past.length,
      incomplete: Math.min(ended.length, LATEST) - past.length,
    })
  );
});
