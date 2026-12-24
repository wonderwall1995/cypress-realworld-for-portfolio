import React, { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  TextField,
  Typography,
} from "@mui/material";
import { formatAmount, isValidRepaymentDollars, Loan } from "@rwa/shared";
import AccountSelect, { AccountChoice } from "./AccountSelect";
import { httpClient } from "../utils/asyncUtils";
import { API_BASE } from "../utils/apiUtils";
import { apiErrorText } from "../utils/apiErrors";
import { BANK_ACCOUNTS_CHANGED } from "../utils/bankAccountEvents";

interface Props {
  loan: Loan;
  /** my bank accounts: one of them pays */
  accounts: AccountChoice[];
  onClose: () => void;
}

/** Repay a part or all of a loan from one of my bank accounts. It closes only after the server approved. */
const RepayLoanDialog: React.FC<Props> = ({ loan, accounts, onClose }) => {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [amountText, setAmountText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const amount = Number(amountText);
  const amountOk = /^\d+$/.test(amountText) && isValidRepaymentDollars(loan.remaining, amount);
  const amountError =
    amountText !== "" && !amountOk
      ? `1 이상 ${(loan.remaining / 100).toLocaleString()} 이하의 정수(달러)를 입력하세요`
      : "";

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await httpClient.post(`${API_BASE}/loans/${loan.id}/repayments`, {
        bankAccountId: accountId,
        amount,
      });
      window.dispatchEvent(new Event(BANK_ACCOUNTS_CHANGED));
      onClose();
    } catch (e) {
      setError(apiErrorText(e, "상환하지 못했습니다."));
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" data-testid="loan-repay-dialog">
      <DialogTitle>대출 상환</DialogTitle>
      <DialogContent>
        <Typography variant="body2" gutterBottom>
          {loan.bankName} {loan.accountNumber} · 남은 상환액 {formatAmount(loan.remaining)}
        </Typography>
        <AccountSelect
          label="출금할 은행 계좌"
          testId="loan-repay-account"
          accounts={accounts}
          value={accountId}
          onChange={setAccountId}
          neededCents={amountOk ? amount * 100 : undefined}
        />
        <TextField
          fullWidth
          margin="dense"
          size="small"
          label="상환 금액"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value.trim())}
          error={Boolean(amountError)}
          helperText={amountError || " "}
          InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
          inputProps={{ inputMode: "numeric", "data-testid": "loan-repay-amount-input" }}
        />
        {error && (
          <Alert severity="error" data-testid="loan-repay-error">
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} data-testid="loan-repay-cancel">
          취소
        </Button>
        <Button
          variant="contained"
          disabled={!amountOk || !accountId || busy}
          onClick={submit}
          data-testid="loan-repay-submit"
        >
          상환
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default RepayLoanDialog;
