/**
 * A single run ("pnpm test", a part or all) asks the server for an id, so that its tests are recorded too.
 * Without the secret or a server that knows single runs, the tests run as before and nothing is recorded.
 */
import { mkdirSync, rmSync, writeFileSync } from "fs";
import { dirname } from "path";
import { SINGLE_RUN_FILE } from "../playwright.config";
import { runCode } from "./test-run-code";
import { post } from "./test-run-results";

export default async function setup() {
  rmSync(SINGLE_RUN_FILE, { force: true }); // the id of an older run must never be used again
  if (!process.env.TEST_RUN_SECRET) return;
  const run = await post("/single", { platform: "web", device: "playwright", code: runCode() });
  if (!run) return console.warn("[test run] this run is not recorded: the server did not open it");
  mkdirSync(dirname(SINGLE_RUN_FILE), { recursive: true });
  writeFileSync(SINGLE_RUN_FILE, JSON.stringify(run));
}
