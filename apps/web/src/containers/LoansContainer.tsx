import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Button,
  InputAdornment,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import {
  formatAmount,
  formatRate,
  isValidLoanDollars,
  Loan,
  LOAN_BANKS,
  LOAN_PRODUCT_IDS,
  LOAN_PRODUCTS,
  LoanProductId,
} from "@rwa/shared";
import AccountSelect, { AccountChoice, toChoice } from "../components/AccountSelect";
import RepayLoanDialog from "../components/RepayLoanDialog";
import { httpClient } from "../utils/asyncUtils";
import { API_BASE } from "../utils/apiUtils";
import { apiErrorText } from "../utils/apiErrors";
import { BANK_ACCOUNTS_CHANGED } from "../utils/bankAccountEvents";

/** Take a loan (it is paid into one of my bank accounts right away), see my loan accounts and repay them. */
const LoansContainer: React.FC = () => {
  const [product, setProduct] = useState<LoanProductId>("mortgage");
  const [bankName, setBankName] = useState(LOAN_BANKS[0]);
  const [repaying, setRepaying] = useState<Loan | undefined>();
  const [accounts, setAccounts] = useState<AccountChoice[] | undefined>();
  const [accountId, setAccountId] = useState("");
  const [amountText, setAmountText] = useState("");
  const [loans, setLoans] = useState<Loan[] | undefined>();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [accountsResp, loansResp] = await Promise.all([
        httpClient.get(`${API_BASE}/bankAccounts`),
        httpClient.get(`${API_BASE}/loans`),
      ]);
      const choices: AccountChoice[] = accountsResp.data.results.map(toChoice);
      setAccounts(choices);
      setAccountId((id) => (choices.some((a) => a.id === id) ? id : (choices[0]?.id ?? "")));
      setLoans(loansResp.data.loans);
    } catch (e) {
      setError(apiErrorText(e, "대출 정보를 불러오지 못했습니다."));
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(BANK_ACCOUNTS_CHANGED, load);
    return () => window.removeEventListener(BANK_ACCOUNTS_CHANGED, load);
  }, [load]);

  const { name, maxDollars } = LOAN_PRODUCTS[product];
  const amount = Number(amountText);
  const amountOk = /^\d+$/.test(amountText) && isValidLoanDollars(product, amount);
  const amountError =
    amountText !== "" && !amountOk
      ? `1 이상 ${maxDollars.toLocaleString()} 이하의 정수(달러)를 입력하세요`
      : "";

  const submit = async () => {
    setBusy(true);
    setError("");
    setDone("");
    try {
      await httpClient.post(`${API_BASE}/loans`, {
        product,
        bankName,
        bankAccountId: accountId,
        amount,
      });
      setAmountText("");
      setDone(`${name} ${formatAmount(amount * 100)}가 입금되었습니다`);
      // this screen, the sidebar balance and the account list read the new balance
      window.dispatchEvent(new Event(BANK_ACCOUNTS_CHANGED));
    } catch (e) {
      setError(apiErrorText(e, "대출을 받지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper sx={{ padding: 2 }}>
      <Typography component="h2" variant="h6" color="primary" gutterBottom>
        대출
      </Typography>
      <TextField
        select
        fullWidth
        margin="dense"
        size="small"
        label="대출 상품"
        value={product}
        onChange={(e) => setProduct(e.target.value as LoanProductId)}
        inputProps={{ "data-testid": "loan-product-value" }}
        SelectProps={{
          SelectDisplayProps: {
            "data-testid": "loan-product",
          } as React.HTMLAttributes<HTMLDivElement>,
        }}
      >
        {LOAN_PRODUCT_IDS.map((id) => (
          <MenuItem key={id} value={id} data-testid={`loan-product-${id}`}>
            {LOAN_PRODUCTS[id].name} · 연 {formatRate(LOAN_PRODUCTS[id].annualRateBp)} · 한 번에
            최대 {formatAmount(LOAN_PRODUCTS[id].maxDollars * 100)}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        fullWidth
        margin="dense"
        size="small"
        label="대출 은행"
        value={bankName}
        onChange={(e) => setBankName(e.target.value)}
        inputProps={{ "data-testid": "loan-bank-value" }}
        SelectProps={{
          SelectDisplayProps: {
            "data-testid": "loan-bank",
          } as React.HTMLAttributes<HTMLDivElement>,
        }}
      >
        {LOAN_BANKS.map((bank) => (
          <MenuItem key={bank} value={bank} data-testid={`loan-bank-${bank}`}>
            {bank}
          </MenuItem>
        ))}
      </TextField>
      <AccountSelect
        label="입금받을 은행 계좌"
        testId="loan-account"
        accounts={accounts}
        value={accountId}
        onChange={setAccountId}
      />
      {accounts?.length === 0 && (
        <Button component={RouterLink} to="/bankaccounts/new" data-testid="loan-go-bankaccounts">
          은행 계좌 만들기
        </Button>
      )}
      <TextField
        fullWidth
        margin="dense"
        size="small"
        label="대출 금액"
        value={amountText}
        onChange={(e) => setAmountText(e.target.value.trim())}
        error={Boolean(amountError)}
        helperText={amountError || " "}
        FormHelperTextProps={{ "data-testid": "loan-amount-help" } as object}
        InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
        inputProps={{ inputMode: "numeric", "data-testid": "loan-amount-input" }}
      />
      <Button
        variant="contained"
        disabled={!amountOk || !accountId || busy}
        onClick={submit}
        data-testid="loan-submit"
      >
        대출 받기
      </Button>
      {error && (
        <Alert severity="error" data-testid="loan-error" sx={{ marginTop: 1 }}>
          {error}
        </Alert>
      )}
      {done && (
        <Alert severity="success" data-testid="loan-done" sx={{ marginTop: 1 }}>
          {done}
        </Alert>
      )}
      <Typography component="h3" variant="subtitle1" sx={{ marginTop: 3 }}>
        내 대출 계좌
      </Typography>
      {loans?.length === 0 && (
        <Typography variant="body2" color="textSecondary" data-testid="loan-empty">
          받은 대출이 없습니다
        </Typography>
      )}
      <List data-testid="loan-list">
        {loans?.map((loan) => (
          <ListItem key={loan.id} data-testid={`loan-item-${loan.id}`} disableGutters>
            <ListItemText
              primary={`${LOAN_PRODUCTS[loan.product].name} ${formatAmount(loan.amount)}`}
              secondary={`${loan.bankName} ${loan.accountNumber} · 연 ${formatRate(loan.annualRateBp)} · ${new Date(loan.createdAt).toLocaleDateString("ko-KR")}`}
              primaryTypographyProps={{ "data-testid": `loan-title-${loan.id}` } as object}
              secondaryTypographyProps={{ "data-testid": `loan-account-info-${loan.id}` } as object}
            />
            <Typography
              variant="body2"
              color={loan.remaining === 0 ? "success.main" : "textPrimary"}
              data-testid={`loan-remaining-${loan.id}`}
              sx={{ flexShrink: 0, marginX: 2 }}
            >
              {loan.remaining === 0 ? "상환 완료" : `남은 상환액 ${formatAmount(loan.remaining)}`}
            </Typography>
            {loan.remaining > 0 && (
              <Button
                variant="outlined"
                size="small"
                onClick={() => setRepaying(loan)}
                data-testid={`loan-repay-${loan.id}`}
              >
                상환
              </Button>
            )}
          </ListItem>
        ))}
      </List>
      {repaying && (
        <RepayLoanDialog
          loan={repaying}
          accounts={accounts ?? []}
          onClose={() => setRepaying(undefined)}
        />
      )}
    </Paper>
  );
};

export default LoansContainer;
