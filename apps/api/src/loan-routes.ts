///<reference path="types.ts" />

import express from "express";

import { getLoansByUserId, takeLoan } from "./loan-service";
import { asyncHandler } from "./async-handler";
import { ensureAuthenticated, validateMiddleware } from "./helpers";
import { isLoanValidator } from "./validators";
const router = express.Router();

// Routes

//GET /loans (scoped-user)
router.get(
  "/",
  ensureAuthenticated,
  asyncHandler(async (req, res) => {
    res.status(200).json({ loans: await getLoansByUserId(req.user?.id!) });
  })
);

//POST /loans (scoped-user) - paid into one of the user's bank accounts right away
router.post(
  "/",
  ensureAuthenticated,
  validateMiddleware(isLoanValidator),
  asyncHandler(async (req, res) => {
    const { product, bankAccountId, amount } = req.body;
    res
      .status(201)
      .json({ loan: await takeLoan(req.user?.id!, { product, bankAccountId, amount }) });
  })
);

export default router;
