import { body, check, oneOf, query, sanitizeQuery } from "express-validator";
import { isValid } from "shortid";
import { TransactionStatus, DefaultPrivacyLevel, NotificationsType } from "@rwa/shared";
import { includes } from "lodash/fp";
import {
  ACCOUNT_NUMBER_PATTERN,
  LOAN_TERMS_MONTHS,
  MAX_AMOUNT_DOLLARS,
  MAX_BALANCE_CENTS,
  PHONE_NUMBER_PATTERN,
} from "@rwa/shared";

const TransactionStatusValues = Object.values(TransactionStatus);
const DefaultPrivacyLevelValues = Object.values(DefaultPrivacyLevel);
const NotificationsTypeValues = Object.values(NotificationsType);

// Validators

const isShortId = (value: string) => isValid(value);

export const shortIdValidation = (key: string) => check(key).custom(isShortId);

export const searchValidation = query("q").exists();

export const userFieldsValidator = oneOf([
  check("firstName").exists(),
  check("lastName").exists(),
  check("password").exists(),
  check("avatar").exists(),
  check("defaultPrivacyLevel").exists(),
]);

// POST /bankTransfers: move whole dollars between a bank account and the app balance
export const isBankTransferValidator = [
  body("bankAccountId").custom(isShortId),
  body("amount").isInt({ min: 1 }).toInt(),
  body("type").isIn(["deposit", "withdrawal"]),
];

// POST /loans: the product, the bank and the most a product allows are in the database (loan-service.ts)
export const isLoanValidator = [
  body("product").isString().notEmpty().bail(),
  body("bankName").isString().notEmpty(),
  body("termMonths").isIn(LOAN_TERMS_MONTHS).toInt(),
  body("bankAccountId").custom(isShortId),
  body("amount").isInt({ min: 1 }).toInt(),
];

// POST /loans/:loanId/repayments: what is still owed is checked in loan-service.ts
export const isLoanRepaymentValidator = [
  body("bankAccountId").custom(isShortId),
  body("amount").isInt({ min: 1 }).toInt(),
];

// POST /autoTransfers: a transfer needs a receiver and an account of theirs, a loan repayment needs the loan
export const isAutoTransferValidator = [
  body("kind").isIn(["transfer", "loan"]),
  body("fromAccountId").custom(isShortId),
  body("amount").isInt({ min: 1, max: MAX_AMOUNT_DOLLARS }).toInt(),
  body("dayOfMonth").isInt({ min: 1, max: 31 }).toInt(),
  body("memo").optional().isString().trim().isLength({ max: 100 }),
  body("receiverId").if(body("kind").equals("transfer")).custom(isShortId),
  body("toAccountId").if(body("kind").equals("transfer")).custom(isShortId),
  body("loanId").if(body("kind").equals("loan")).custom(isShortId),
];

export const isDemoRunDateValidator = [
  body("date")
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .bail()
    .custom((value) => isDateValue(value))
    .withMessage("date must be a day (YYYY-MM-DD)"),
];

export const isBankAccountValidator = [
  body("bankName").isString().trim().notEmpty().withMessage("bankName is required"),
  body("accountNumber")
    .isString()
    .trim()
    .matches(ACCOUNT_NUMBER_PATTERN)
    .withMessage("accountNumber must be 9 to 12 digits"),
];

export const isUserValidator = [
  check("firstName").optional({ checkFalsy: true }).isString().trim(),
  check("lastName").optional({ checkFalsy: true }).isString().trim(),
  check("username").optional({ checkFalsy: true }).isString().trim(),
  check("password").optional({ checkFalsy: true }).isString().trim(),
  check("email")
    .optional({ checkFalsy: true })
    .isString()
    .trim()
    .isEmail()
    .withMessage("email must be a valid e-mail address"),
  check("phoneNumber")
    .optional({ checkFalsy: true })
    .isString()
    .trim()
    .matches(PHONE_NUMBER_PATTERN)
    .withMessage("phoneNumber must be a valid phone number"),
  check("avatar").optional({ checkFalsy: true }).isURL().trim(),
  check("defaultPrivacyLevel").optional({ checkFalsy: true }).isIn(["public", "private"]),
];

// Extra rule for a profile change only: a name may be left out, but not emptied (the screen refuses it too).
export const isProfileNameValidator = ["firstName", "lastName"].map((name) =>
  body(name).optional().isString().trim().notEmpty().withMessage(`${name} is required`)
);

// Extra rule for sign-up only: a phone number is required (settings can still change it later).
export const isSignUpValidator = [
  body("phoneNumber")
    .isString()
    .trim()
    .matches(PHONE_NUMBER_PATTERN)
    .withMessage("phoneNumber is required and must be a valid phone number"),
];

export const sanitizeTransactionStatus = sanitizeQuery("status").customSanitizer((value) => {
  /* istanbul ignore if*/
  if (includes(value, TransactionStatusValues)) {
    return value;
  }
  return;
});

// Filters of the transaction lists (all optional):
//  - deposit / withdrawal amounts, in cents; a minimum above its maximum is refused (equal is fine)
//  - a date range; either side may be missing, a start after the end is refused (the same day is fine)
const centsQuery = (name: string) =>
  query(name)
    .optional({ checkFalsy: true })
    .isInt({ min: 0, max: MAX_BALANCE_CENTS })
    .withMessage(`${name} must be a whole number of cents from 0`)
    .toInt();

const minNotAboveMax = (minName: string, maxName: string) =>
  query(maxName)
    .optional({ checkFalsy: true })
    .custom((max, { req }) => {
      const min = (req.query as any)[minName];
      if (min !== undefined && min !== "" && Number(min) > Number(max)) {
        throw new Error(`${minName} must not be above ${maxName}`);
      }
      return true;
    });

// Date.parse moves a day that does not exist (2027-02-30) to the next month, so the written day is checked too
const isRealDay = (value: string) => {
  const written = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!written) return true; // not written as YYYY-MM-DD: Date.parse alone decides
  const [year, month, day] = written.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const isDateValue = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) && isRealDay(value);

export const transactionFilterValidators = [
  centsQuery("depositMin"),
  centsQuery("depositMax"),
  centsQuery("withdrawalMin"),
  centsQuery("withdrawalMax"),
  minNotAboveMax("depositMin", "depositMax"),
  minNotAboveMax("withdrawalMin", "withdrawalMax"),
  query("dateRangeStart")
    .optional({ checkFalsy: true })
    .custom(isDateValue)
    .withMessage("dateRangeStart must be a date"),
  query("dateRangeEnd")
    .optional({ checkFalsy: true })
    .custom(isDateValue)
    .withMessage("dateRangeEnd must be a date")
    .custom((end, { req }) => {
      const start = (req.query as any).dateRangeStart;
      if (start && Date.parse(start) > Date.parse(end)) {
        throw new Error("dateRangeStart must not be after dateRangeEnd");
      }
      return true;
    }),
];

export const isTransactionQSValidator = [
  query("status").isIn(TransactionStatusValues).optional().trim(),
  query("receiverId").optional({ checkFalsy: true }).isString().trim(),
  query("senderId").optional({ checkFalsy: true }).isString().trim(),
  query("rangeStartTs").optional({ checkFalsy: true }).isString().trim(),
  query("rangeEndTs").optional({ checkFalsy: true }).isString().trim(),
  ...transactionFilterValidators,
];

export const isTransactionPayloadValidator = [
  // only transfers (payments) are created; the old request -> notice -> accept flow is gone
  body("transactionType").isIn(["payment"]).trim(),
  // not the old "contacts": there is no friends list any more
  body("privacyLevel")
    .optional()
    .isIn([DefaultPrivacyLevel.public, DefaultPrivacyLevel.private])
    .trim(),
  body("source").optional().isString().trim(),
  body("myAccountId").isString().trim().notEmpty(),
  body("otherAccountId").optional().isString().trim(),
  body("password").optional().isString(),
  body("receiverId").isString().trim(),
  body("description").isString().trim(),
  // whole dollars, 1 or more, up to what the 32-bit cents column can hold
  body("amount")
    .trim()
    .isInt({ min: 1, max: MAX_AMOUNT_DOLLARS })
    .withMessage(`amount must be a whole number of dollars from 1 to ${MAX_AMOUNT_DOLLARS}`)
    .toInt(),
];

export const isTransactionPublicQSValidator = [
  query("order").optional({ checkFalsy: true }).isIn(["default"]),
  ...transactionFilterValidators,
];

export const isCommentValidator = body("content")
  .isString()
  .trim()
  .notEmpty()
  .withMessage("content is required");

export const isNotificationsBodyValidator = [
  body("items.*.type").isIn(NotificationsTypeValues).trim(),
  body("items.*.transactionId").custom(isShortId),
];

export const isNotificationPatchValidator = [body("isRead").isBoolean()];

export const isValidEntityValidator = [
  check("entity")
    .isIn([
      "users",
      "bankaccounts",
      "notifications",
      "transactions",
      "likes",
      "comments",
      "banktransfers",
      "loans",
    ])
    .trim(),
];
