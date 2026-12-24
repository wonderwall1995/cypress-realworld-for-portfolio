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
  LOAN_TERMS_MONTHS,
  LoanBank,
  loanInterestCents,
  LoanProduct,
} from "@rwa/shared";
import AccountSelect, { AccountChoice, toChoice } from "../components/AccountSelect";
import LoanHistoryDialog from "../components/LoanHistoryDialog";
import RepayLoanDialog from "../components/RepayLoanDialog";
import { httpClient } from "../utils/asyncUtils";
import { API_BASE } from "../utils/apiUtils";
import { apiErrorText } from "../utils/apiErrors";
import { BANK_ACCOUNTS_CHANGED } from "../utils/bankAccountEvents";

const displayTestId = (id: string) => ({
  SelectDisplayProps: { "data-testid": id } as React.HTMLAttributes<HTMLDivElement>,
});

/** Take a loan (it is paid into one of my bank accounts right away), see my loan accounts and repay them. */
const LoansContainer: React.FC = () => {
  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [banks, setBanks] = useState<LoanBank[]>([]);
  const [productId, setProductId] = useState("");
  const [bankName, setBankName] = useState("");
  const [termMonths, setTermMonths] = useState(LOAN_TERMS_MONTHS[0]);
  const [accounts, setAccounts] = useState<AccountChoice[] | undefined>();
  const [accountId, setAccountId] = useState("");
  const [amountText, setAmountText] = useState("");
  const [loans, setLoans] = useState<Loan[] | undefined>();
  const [repaying, setRepaying] = useState<Loan | undefined>();
  const [showingHistory, setShowingHistory] = useState<Loan | undefined>();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [optionsResp, accountsResp, loansResp] = await Promise.all([
        httpClient.get(`${API_BASE}/loans/options`),
        httpClient.get(`${API_BASE}/bankAccounts`),
        httpClient.get(`${API_BASE}/loans`),
      ]);
      const options: { products: LoanProduct[]; banks: LoanBank[] } = optionsResp.data;
      setProducts(options.products);
      setBanks(options.banks);
      setProductId((id) => id || (options.products[0]?.id ?? ""));
      setBankName((name) => name || (options.banks[0]?.name ?? ""));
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

  const product = products.find((p) => p.id === productId);
  const amount = Number(amountText);
  const amountOk =
    product !== undefined &&
    /^\d+$/.test(amountText) &&
    isValidLoanDollars(product.maxDollars, amount);
  const amountError =
    product && amountText !== "" && !amountOk
      ? `1 이상 ${product.maxDollars.toLocaleString()} 이하의 정수(달러)를 입력하세요`
      : "";
  const interest = amountOk ? loanInterestCents(amount, product.annualRateBp, termMonths) : 0;

  const submit = async () => {
    setBusy(true);
    setError("");
    setDone("");
    try {
      await httpClient.post(`${API_BASE}/loans`, {
        product: productId,
        bankName,
        termMonths,
        bankAccountId: accountId,
        amount,
      });
      setAmountText("");
      setDone(`${product?.name} ${formatAmount(amount * 100)}가 입금되었습니다`);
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
        value={productId}
        onChange={(e) => setProductId(e.target.value)}
        inputProps={{ "data-testid": "loan-product-value" }}
        SelectProps={displayTestId("loan-product")}
      >
        {products.map((p) => (
          <MenuItem key={p.id} value={p.id} data-testid={`loan-product-${p.id}`}>
            {p.name} · 연 {formatRate(p.annualRateBp)} · 한 번에 최대{" "}
            {formatAmount(p.maxDollars * 100)}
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
        SelectProps={displayTestId("loan-bank")}
      >
        {banks.map(({ name }) => (
          <MenuItem key={name} value={name} data-testid={`loan-bank-${name}`}>
            {name}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        fullWidth
        margin="dense"
        size="small"
        label="대출 기간"
        value={termMonths}
        onChange={(e) => setTermMonths(Number(e.target.value))}
        inputProps={{ "data-testid": "loan-term-value" }}
        SelectProps={displayTestId("loan-term")}
      >
        {LOAN_TERMS_MONTHS.map((months) => (
          <MenuItem key={months} value={months} data-testid={`loan-term-${months}`}>
            {months}개월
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
        helperText={
          amountError ||
          (amountOk
            ? `이자 ${formatAmount(interest)} · 갚을 총액 ${formatAmount(amount * 100 + interest)}`
            : " ")
        }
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
              primary={`${products.find((p) => p.id === loan.product)?.name ?? loan.product} ${formatAmount(loan.amount)}`}
              secondary={`${loan.bankName} ${loan.accountNumber} · 연 ${formatRate(loan.annualRateBp)} · ${loan.termMonths}개월 · 이자 ${formatAmount(loan.interest)} · ${new Date(loan.createdAt).toLocaleDateString("ko-KR")}`}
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
            <Button
              size="small"
              onClick={() => setShowingHistory(loan)}
              data-testid={`loan-history-${loan.id}`}
            >
              내역
            </Button>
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
      {showingHistory && (
        <LoanHistoryDialog loan={showingHistory} onClose={() => setShowingHistory(undefined)} />
      )}
    </Paper>
  );
};

export default LoansContainer;
