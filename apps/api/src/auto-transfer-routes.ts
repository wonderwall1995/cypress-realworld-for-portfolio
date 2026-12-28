///<reference path="types.ts" />

import express from "express";

import {
  cancelAutoTransfer,
  createAutoTransfer,
  getAutoTransferRuns,
  getAutoTransfersByUserId,
} from "./auto-transfer-service";
import { asyncHandler } from "./async-handler";
import { ensureAuthenticated, validateMiddleware } from "./helpers";
import { checkPasswordAgain } from "./password-attempts";
import { isAutoTransferValidator, shortIdValidation } from "./validators";
const router = express.Router();

// Routes

//GET /autoTransfers (scoped-user)
router.get(
  "/",
  ensureAuthenticated,
  asyncHandler(async (req, res) => {
    res.status(200).json({ autoTransfers: await getAutoTransfersByUserId(req.user?.id!) });
  })
);

//POST /autoTransfers (scoped-user) - the password is asked here once, not at every run
router.post(
  "/",
  ensureAuthenticated,
  validateMiddleware(isAutoTransferValidator),
  asyncHandler(async (req, res) => {
    const { password, kind, fromAccountId, amount, dayOfMonth, memo } = req.body;
    const { receiverId, toAccountId, loanId } = req.body;
    await checkPasswordAgain(req.user?.id!, password);
    const autoTransfer = await createAutoTransfer(req.user?.id!, {
      kind,
      fromAccountId,
      amount,
      dayOfMonth,
      memo,
      receiverId,
      toAccountId,
      loanId,
    });
    res.status(201).json({ autoTransfer });
  })
);

//GET /autoTransfers/:autoTransferId/runs (scoped-user)
router.get(
  "/:autoTransferId/runs",
  ensureAuthenticated,
  validateMiddleware([shortIdValidation("autoTransferId")]),
  asyncHandler(async (req, res) => {
    const runs = await getAutoTransferRuns(req.user?.id!, req.params.autoTransferId);
    res.status(200).json({ runs });
  })
);

//DELETE /autoTransfers/:autoTransferId (scoped-user) - stops it, the record and its runs stay
router.delete(
  "/:autoTransferId",
  ensureAuthenticated,
  validateMiddleware([shortIdValidation("autoTransferId")]),
  asyncHandler(async (req, res) => {
    await cancelAutoTransfer(req.user?.id!, req.params.autoTransferId);
    res.sendStatus(204);
  })
);

export default router;
