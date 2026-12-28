///<reference path="types.ts" />

import express from "express";

import {
  getLoanOptions,
  getLoanRepayments,
  getLoansByUserId,
  repayLoan,
  takeLoan,
} from "./loan-service";
import { asyncHandler } from "./async-handler";
import { ensureAuthenticated, validateMiddleware } from "./helpers";
import { isLoanRepaymentValidator, isLoanValidator, shortIdValidation } from "./validators";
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

//GET /loans/options - the products and banks a member can choose from
router.get(
  "/options",
  ensureAuthenticated,
  asyncHandler(async (_req, res) => {
    res.status(200).json(await getLoanOptions());
  })
);

//POST /loans (scoped-user) - paid into one of the user's bank accounts right away
router.post(
  "/",
  ensureAuthenticated,
  validateMiddleware(isLoanValidator),
  asyncHandler(async (req, res) => {
    const { product, bankName, termMonths, bankAccountId, amount } = req.body;
    const input = { product, bankName, termMonths, bankAccountId, amount };
    res.status(201).json({ loan: await takeLoan(req.user?.id!, input) });
  })
);

//GET /loans/:loanId/repayments (scoped-user)
router.get(
  "/:loanId/repayments",
  ensureAuthenticated,
  validateMiddleware([shortIdValidation("loanId")]),
  asyncHandler(async (req, res) => {
    const repayments = await getLoanRepayments(req.user?.id!, req.params.loanId);
    res.status(200).json({ repayments });
  })
);

//POST /loans/:loanId/repayments (scoped-user) - pays a part or all of what is still owed
router.post(
  "/:loanId/repayments",
  ensureAuthenticated,
  validateMiddleware([shortIdValidation("loanId"), ...isLoanRepaymentValidator]),
  asyncHandler(async (req, res) => {
    const { bankAccountId, amount } = req.body;
    const loan = await repayLoan(req.user?.id!, req.params.loanId, { bankAccountId, amount });
    res.status(201).json({ loan });
  })
);

export default router;
