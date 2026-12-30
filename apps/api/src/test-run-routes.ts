/**
 * Run numbers and fixtures for the test runners (Playwright, Wdio). Open in every NODE_ENV, also production:
 * the App tests talk to the deployed server. Everything except /latest needs the secret (see test-run-secret.ts).
 */
import express from "express";
import { body, param, query } from "express-validator";
import { asyncHandler } from "./async-handler";
import { validateMiddleware } from "./helpers";
import { getRunResults, MAX_STEPS, recordResult, recordStart } from "./test-result-db";
import { endSingleRun, startSingleRun } from "./single-run-db";
import { getRunSummary } from "./run-summary";
import { getTestRunSecret, hasTestRunSecret } from "./test-run-secret";
import { VERSION_PATTERN } from "./test-version-db";
import {
  getLatestPublicFixtures,
  getRunFixtures,
  listRuns,
  reportRun,
  RunEvent,
  startRun,
} from "./test-run-db";

const router = express.Router();

// GET /testRuns/latest - for everyone: the values of the newest number, without usernames and passwords
router.get(
  "/latest",
  asyncHandler(async (_req, res) => {
    res.status(200).json(await getLatestPublicFixtures());
  })
);

// ---- from here on the secret is needed ----
router.use((req, res, next) => {
  const secret = getTestRunSecret();
  if (!secret) return res.status(404).json({ error: "not found" }); // closed on this server
  if (!hasTestRunSecret(req.headers.authorization, secret)) {
    return res.status(401).json({ error: "the test-run secret is missing or wrong" });
  }
  res.locals.testRunSecret = secret;
  next();
});

const PLATFORMS = ["web", "app"];
const platformInBody = body("platform").isIn(PLATFORMS).withMessage("platform must be web or app");
const runNoInPath = param("runNo").isInt({ min: 1, max: 2_147_483_647 }).toInt();

// what a run is made of: the platform, the device and the code that it runs
const runBody = [
  platformInBody,
  body("device").optional().isString().trim().isLength({ max: 100 }),
  // which code runs: the commit of the tests, and the fingerprint of the Web screens or of the App build
  body("code").optional().isObject(),
  body("code.testCommit")
    .optional()
    .matches(/^[0-9a-f]{7,40}$/),
  body("code.testDirty").optional().isBoolean({ strict: true }),
  body("code.target")
    .optional()
    .matches(/^[0-9a-f]{16}$/),
  // the version that a person wrote for the Web screens or for the App build, for example 0.101
  body("code.targetVersion").optional().isString().matches(VERSION_PATTERN),
];

// what a result says about one piece of code: a test ("") or a tool it called ("steps.*.")
const codeOutcome = (at: "" | "steps.*.") => [
  body(`${at}name`).isString().trim().isLength({ min: 1, max: 200 }),
  body(`${at}file`).isString().trim().isLength({ min: 1, max: 200 }),
  body(`${at}status`).isIn(["passed", "failed", "skipped"]),
  body(`${at}startedAt`).isISO8601({ strict: true }),
  body(`${at}durationMs`).isInt({ min: 0, max: 2_147_483_647 }).toInt(),
  body(`${at}errorMessage`).optional({ nullable: true }).isString(),
];

// the label of the test. Not only the labels of the fixture rules: the App has tests of its own
const testCaseInBody = body("testCase")
  .matches(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .isLength({ max: 50 });
const attemptInBody = body("attempt").optional().isInt({ min: 1, max: 100 }).toInt();
const startBody = [
  platformInBody,
  testCaseInBody,
  attemptInBody,
  body("name").isString().trim().isLength({ min: 1, max: 200 }),
  body("file").isString().trim().isLength({ min: 1, max: 200 }),
  body("startedAt").isISO8601({ strict: true }),
];
const resultBody = [
  platformInBody,
  testCaseInBody,
  attemptInBody,
  body("steps").optional().isArray({ max: MAX_STEPS }),
  body("steps.*.kind").isIn(["common", "api", "fixture"]),
  ...codeOutcome(""),
  ...codeOutcome("steps.*."),
];
const idInPath = param("id").isInt({ min: 1, max: 2_147_483_647 }).toInt();

// GET /testRuns/summary - every run, numbered and single, with its success or failure
router.get(
  "/summary",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ runs: await getRunSummary(500) });
  })
);

// POST /testRuns/single { platform, device?, code? } - a run without a number ("pnpm test")
router.post(
  "/single",
  validateMiddleware(runBody),
  asyncHandler(async (req, res) => {
    const { platform, device, code } = req.body;
    res.status(201).json(await startSingleRun(platform, device, code));
  })
);

router.post(
  "/single/:id/starts",
  validateMiddleware([idInPath, ...startBody]),
  asyncHandler(async (req, res) => {
    const ref = { singleId: Number(req.params.id) };
    const answer = await recordStart(ref, req.body.platform, req.body);
    res.status(answer.stored > 0 ? 201 : 200).json(answer);
  })
);

router.post(
  "/single/:id/results",
  validateMiddleware([idInPath, ...resultBody]),
  asyncHandler(async (req, res) => {
    const ref = { singleId: Number(req.params.id) };
    const answer = await recordResult(ref, req.body.platform, req.body);
    res.status(answer.stored > 0 ? 201 : 200).json(answer);
  })
);

// POST /testRuns/single/:id/finish | block { platform, planned? } - planned: how many tests the run was to play
router.post(
  "/single/:id/:event(finish|block)",
  validateMiddleware([
    idInPath,
    platformInBody,
    body("planned").optional().isInt({ min: 0, max: 10_000 }).toInt(),
  ]),
  asyncHandler(async (req, res) => {
    const { platform, planned } = req.body;
    const event = req.params.event as "finish" | "block";
    res.status(200).json(await endSingleRun(Number(req.params.id), platform, event, planned));
  })
);

// POST /testRuns/:runNo/starts - one test has started
router.post(
  "/:runNo/starts",
  validateMiddleware([runNoInPath, ...startBody]),
  asyncHandler(async (req, res) => {
    const ref = { runNo: Number(req.params.runNo) };
    const answer = await recordStart(ref, req.body.platform, req.body);
    res.status(answer.stored > 0 ? 201 : 200).json(answer);
  })
);

// POST /testRuns { platform, device?, code? } - joins the newest number or opens the next one
router.post(
  "/",
  validateMiddleware(runBody),
  asyncHandler(async (req, res) => {
    const { platform, device, code } = req.body;
    const secret = res.locals.testRunSecret;
    const started = await startRun(platform, device, secret, new Date(), code);
    res.status(started.opened ? 201 : 200).json(started);
  })
);

// GET /testRuns - every number, newest first
router.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ runs: await listRuns() });
  })
);

// GET /testRuns/:runNo/fixtures?platform=web - the values of one number, as that platform used them
router.get(
  "/:runNo/fixtures",
  validateMiddleware([
    runNoInPath,
    query("platform").isIn(PLATFORMS).withMessage("platform must be web or app"),
  ]),
  asyncHandler(async (req, res) => {
    const runNo = Number(req.params.runNo);
    const platform = req.query.platform as "web" | "app";
    const fixtures = await getRunFixtures(runNo, platform, res.locals.testRunSecret);
    res.status(200).json({ runNo, fixtures });
  })
);

// POST /testRuns/:runNo/results - one test and the tools it called. 201 stored, 200 it was stored before.
router.post(
  "/:runNo/results",
  validateMiddleware([runNoInPath, ...resultBody]),
  asyncHandler(async (req, res) => {
    const answer = await recordResult(Number(req.params.runNo), req.body.platform, req.body);
    res.status(answer.stored > 0 ? 201 : 200).json(answer);
  })
);

// GET /testRuns/:runNo/results - every stored result of one number
router.get(
  "/:runNo/results",
  validateMiddleware([runNoInPath]),
  asyncHandler(async (req, res) => {
    const runNo = Number(req.params.runNo);
    res.status(200).json({ runNo, results: await getRunResults(runNo) });
  })
);

// POST /testRuns/:runNo/signal | finish | block { platform }
router.post(
  "/:runNo/:event(signal|finish|block)",
  validateMiddleware([runNoInPath, platformInBody]),
  asyncHandler(async (req, res) => {
    const runNo = Number(req.params.runNo);
    res.status(200).json(await reportRun(runNo, req.body.platform, req.params.event as RunEvent));
  })
);

export default router;
