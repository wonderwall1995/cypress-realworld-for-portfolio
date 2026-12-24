///<reference path="types.ts" />

import express from "express";

import { getLoansByUserId, repayLoan, takeLoan } from "./loan-service";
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

//POST /loans (scoped-user) - paid into one of the user's bank accounts right away
router.post(
  "/",
  ensureAuthenticated,
  validateMiddleware(isLoanValidator),
  asyncHandler(async (req, res) => {
    const { product, bankName, bankAccountId, amount } = req.body;
    res
      .status(201)
      .json({ loan: await takeLoan(req.user?.id!, { product, bankName, bankAccountId, amount }) });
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
