import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { existsSync, readFileSync } from "fs";
import { SELECTION_FILE } from "./playwright.config";
import { Slot, SLOTS } from "./select-fixtures";

const WORD: Record<string, string> = { passed: "성공", failed: "실패", skipped: "건너뜀" };

/** Prints one table at the end: which past run number was used, how it went then, and how it goes now. */
export default class SummaryReporter implements Reporter {
  private results = new Map<string, TestResult>();

  onTestEnd(test: TestCase, result: TestResult) {
    this.results.set(test.title, result);
  }

  onEnd() {
    if (!existsSync(SELECTION_FILE)) return; // the selection failed: the list above says why
    const { slots, covered, candidates, incomplete } = JSON.parse(
      readFileSync(SELECTION_FILE, "utf8")
    );
    const rows = (Object.keys(SLOTS) as Slot[]).map((slot) => {
      const { runNo, result, versions, failedTests = [], skipped } = slots[slot];
      const now = this.results.get(SLOTS[slot]);
      return {
        Fixture: SLOTS[slot],
        번호: runNo ?? "-",
        "그때 결과": result ? [WORD[result], ...failedTests].join(" ") : "-",
        "그때 버전": versions ? `${versions.server ?? "?"} / ${versions.target ?? "?"}` : "-",
        "이번 결과": now ? (WORD[now.status] ?? now.status) : "안 돎",
        "걸린 시간": now && !skipped ? `${(now.duration / 1000).toFixed(1)}초` : "-",
        메모: skipped ?? "",
      };
    });
    console.log(
      `\n리그레션 결과 (지난 번호 ${candidates}개에서 고름, 값이 모자라 뺀 번호 ${incomplete}개, 값의 구간 ${covered})`
    );
    console.table(rows);
  }
}
