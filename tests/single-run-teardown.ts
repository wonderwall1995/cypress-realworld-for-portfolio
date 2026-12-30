/**
 * The end of a single run, while the server is still up (the reporter's onEnd is too late for that).
 * Results that did not arrive are sent again. The server decides: passed, failed or blocked (stopped midway).
 */
import { existsSync, readFileSync } from "fs";
import { SINGLE_PLAN_FILE } from "../playwright.config";
import { keptResults, post, runPath, sendResult } from "./test-run-results";

export default async function teardown() {
  const path = runPath();
  if (!path) return;
  let missing = 0;
  for (const result of keptResults()) if (!(await sendResult(path, result))) missing += 1;
  const planned = existsSync(SINGLE_PLAN_FILE)
    ? JSON.parse(readFileSync(SINGLE_PLAN_FILE, "utf8")).planned
    : undefined;
  // no plan: nobody watched the run. A missing result: it cannot be trusted
  const event = missing === 0 && planned !== undefined ? "finish" : "block";
  const answer = await post(`${path}/${event}`, { platform: "web", planned });
  console.log(`[test run] single run: ${answer?.result ?? "the end was not recorded"}`);
}
