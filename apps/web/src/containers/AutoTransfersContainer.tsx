import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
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
import {
  AutoTransfer,
  AutoTransferKind,
  formatAmount,
  isValidAmountDollars,
  Loan,
  MAX_AMOUNT_DOLLARS,
  nextRunOn,
  OtherUser,
  todayInKorea,
} from "@rwa/shared";
import AccountSelect, { AccountChoice, toChoice } from "../components/AccountSelect";
import AutoTransferRunsDialog from "../components/AutoTransferRunsDialog";
import PasswordConfirmDialog from "../components/PasswordConfirmDialog";
import TransactionCreateStepOne from "../components/TransactionCreateStepOne";
import { httpClient } from "../utils/asyncUtils";
import { API_BASE } from "../utils/apiUtils";
import { apiErrorText } from "../utils/apiErrors";
import { BANK_ACCOUNTS_CHANGED } from "../utils/bankAccountEvents";

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const KIND_NAMES: Record<AutoTransferKind, string> = {
  transfer: "회원에게 이체",
  loan: "대출 상환",
};
const STATUS_NAMES = { active: "", canceled: "해지됨", finished: "상환 완료" };

const displayTestId = (id: string) => ({
  SelectDisplayProps: { "data-testid": id } as React.HTMLAttributes<HTMLDivElement>,
});

/** Register money that moves by itself on a day of every month, see what is registered and stop it. */
const AutoTransfersContainer: React.FC = () => {
  const [kind, setKind] = useState<AutoTransferKind>("transfer");
  const [users, setUsers] = useState<OtherUser[]>([]);
  const [receiver, setReceiver] = useState<OtherUser | undefined>();
  const [toAccounts, setToAccounts] = useState<AccountChoice[] | undefined>();
  const [toAccountId, setToAccountId] = useState("");
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loanId, setLoanId] = useState("");
  const [accounts, setAccounts] = useState<AccountChoice[] | undefined>();
  const [fromAccountId, setFromAccountId] = useState("");
  const [amountText, setAmountText] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [memo, setMemo] = useState("");
  const [autoTransfers, setAutoTransfers] = useState<AutoTransfer[] | undefined>();
  const [confirming, setConfirming] = useState(false);
  const [showingRuns, setShowingRuns] = useState<AutoTransfer | undefined>();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    try {
      const [accountsResp, loansResp, autoResp] = await Promise.all([
        httpClient.get(`${API_BASE}/bankAccounts`),
        httpClient.get(`${API_BASE}/loans`),
        httpClient.get(`${API_BASE}/autoTransfers`),
      ]);
      const choices: AccountChoice[] = accountsResp.data.results.map(toChoice);
      setAccounts(choices);
      setFromAccountId((id) => (choices.some((a) => a.id === id) ? id : (choices[0]?.id ?? "")));
      const owed = (loansResp.data.loans as Loan[]).filter((loan) => loan.remaining > 0);
      setLoans(owed);
      setLoanId((id) => (owed.some((loan) => loan.id === id) ? id : (owed[0]?.id ?? "")));
      setAutoTransfers(autoResp.data.autoTransfers);
    } catch (e) {
      setError(apiErrorText(e, "자동이체 정보를 불러오지 못했습니다."));
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(BANK_ACCOUNTS_CHANGED, load);
    return () => window.removeEventListener(BANK_ACCOUNTS_CHANGED, load);
  }, [load]);

  const searchUsers = useCallback(({ q }: { q: string }) => {
    httpClient
      .get(q.trim() ? `${API_BASE}/users/search` : `${API_BASE}/users`, { params: { q } })
      .then((resp) => setUsers(resp.data.results))
      .catch((e) => setError(apiErrorText(e, "받는 사람을 찾지 못했습니다.")));
  }, []);
  useEffect(() => searchUsers({ q: "" }), [searchUsers]);

  // the receiver's accounts: only the bank name and the last 4 digits are known
  const receiverId = receiver?.id;
  useEffect(() => {
    setToAccounts(undefined);
    setToAccountId("");
    if (!receiverId) return;
    let alive = true;
    httpClient
      .get(`${API_BASE}/bankAccounts/of-user/${receiverId}`)
      .then((resp) => {
        if (!alive) return;
        const choices: AccountChoice[] = resp.data.results.map(toChoice);
        setToAccounts(choices);
        setToAccountId(choices[0]?.id ?? "");
      })
      .catch((e) => alive && setError(apiErrorText(e, "받는 계좌를 불러오지 못했습니다.")));
    return () => {
      alive = false;
    };
  }, [receiverId]);

  const amount = Number(amountText);
  const amountOk = /^\d+$/.test(amountText) && isValidAmountDollars(amount);
  const amountError =
    amountText !== "" && !amountOk
      ? `1 이상 ${MAX_AMOUNT_DOLLARS.toLocaleString()} 이하의 정수(달러)를 입력하세요`
      : "";
  const targetOk = kind === "transfer" ? Boolean(receiver && toAccountId) : Boolean(loanId);
  const firstRunOn = nextRunOn(dayOfMonth, todayInKorea());

  const register = async (password: string) => {
    setError("");
    setDone("");
    const target = kind === "transfer" ? { receiverId, toAccountId, memo } : { loanId };
    try {
      await httpClient.post(`${API_BASE}/autoTransfers`, {
        kind,
        fromAccountId,
        amount,
        dayOfMonth,
        password,
        ...target,
      });
    } catch (e) {
      return apiErrorText(e, "자동이체를 등록하지 못했습니다.");
    }
    setConfirming(false);
    setAmountText("");
    setMemo("");
    setReceiver(undefined);
    setDone(`자동이체를 등록했습니다. 첫 실행일은 ${firstRunOn}입니다`);
    await load();
  };

  const cancel = async (id: string) => {
    setError("");
    setDone("");
    try {
      await httpClient.delete(`${API_BASE}/autoTransfers/${id}`);
    } catch (e) {
      setError(apiErrorText(e, "자동이체를 해지하지 못했습니다."));
    }
    await load();
  };

  return (
    <Paper sx={{ padding: 2 }}>
      <Typography component="h2" variant="h6" color="primary" gutterBottom>
        자동이체
      </Typography>
      <TextField
        select
        fullWidth
        margin="dense"
        size="small"
        label="종류"
        value={kind}
        onChange={(e) => setKind(e.target.value as AutoTransferKind)}
        inputProps={{ "data-testid": "auto-transfer-kind-value" }}
        SelectProps={displayTestId("auto-transfer-kind")}
      >
        {(Object.keys(KIND_NAMES) as AutoTransferKind[]).map((id) => (
          <MenuItem key={id} value={id} data-testid={`auto-transfer-kind-${id}`}>
            {KIND_NAMES[id]}
          </MenuItem>
        ))}
      </TextField>

      {kind === "transfer" && !receiver && (
        <Box sx={{ maxHeight: 320, overflow: "auto" }}>
          <TransactionCreateStepOne
            users={users}
            userListSearch={searchUsers}
            setReceiver={setReceiver}
          />
        </Box>
      )}
      {kind === "transfer" && receiver && (
        <>
          <Box sx={{ display: "flex", alignItems: "center", marginY: 1 }}>
            <Typography sx={{ flex: 1 }} data-testid="auto-transfer-receiver">
              받는 사람: {receiver.lastName} {receiver.firstName}
            </Typography>
            <Button
              size="small"
              onClick={() => setReceiver(undefined)}
              data-testid="auto-transfer-receiver-change"
            >
              변경
            </Button>
          </Box>
          <AccountSelect
            label="받는 은행 계좌"
            testId="auto-transfer-to-account"
            accounts={toAccounts}
            value={toAccountId}
            onChange={setToAccountId}
          />
        </>
      )}
      {kind === "loan" && (
        <TextField
          select
          fullWidth
          margin="dense"
          size="small"
          label="갚을 대출 계좌"
          value={loanId}
          onChange={(e) => setLoanId(e.target.value)}
          disabled={loans.length === 0}
          helperText={loans.length === 0 ? "갚을 대출이 없습니다" : undefined}
          inputProps={{ "data-testid": "auto-transfer-loan-value" }}
          SelectProps={displayTestId("auto-transfer-loan")}
        >
          {loans.map((loan) => (
            <MenuItem key={loan.id} value={loan.id} data-testid={`auto-transfer-loan-${loan.id}`}>
              {loan.bankName} {loan.accountNumber} · 남은 상환액 {formatAmount(loan.remaining)}
            </MenuItem>
          ))}
        </TextField>
      )}

      <AccountSelect
        label="출금할 은행 계좌"
        testId="auto-transfer-from-account"
        accounts={accounts}
        value={fromAccountId}
        onChange={setFromAccountId}
      />
      <TextField
        fullWidth
        margin="dense"
        size="small"
        label="매월 보낼 금액"
        value={amountText}
        onChange={(e) => setAmountText(e.target.value.trim())}
        error={Boolean(amountError)}
        helperText={amountError || undefined}
        FormHelperTextProps={{ "data-testid": "auto-transfer-amount-help" } as object}
        InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
        inputProps={{ inputMode: "numeric", "data-testid": "auto-transfer-amount-input" }}
      />
      <TextField
        select
        fullWidth
        margin="dense"
        size="small"
        label="매월 보낼 날"
        value={dayOfMonth}
        onChange={(e) => setDayOfMonth(Number(e.target.value))}
        helperText={`첫 실행일: ${firstRunOn}${dayOfMonth > 28 ? " (그 날이 없는 달은 말일)" : ""}`}
        FormHelperTextProps={{ "data-testid": "auto-transfer-day-help" } as object}
        inputProps={{ "data-testid": "auto-transfer-day-value" }}
        SelectProps={{
          ...displayTestId("auto-transfer-day"),
          // 31 days are a long list: keep its end above the demo footer, which would cover it
          MenuProps: {
            marginThreshold: 64,
            PaperProps: { sx: { maxHeight: "calc(100% - 128px)" } },
          },
        }}
      >
        {DAYS.map((day) => (
          <MenuItem key={day} value={day} data-testid={`auto-transfer-day-${day}`}>
            {day}일
          </MenuItem>
        ))}
      </TextField>
      {kind === "transfer" && (
        <TextField
          fullWidth
          margin="dense"
          size="small"
          label="메모 (선택)"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          inputProps={{ maxLength: 100, "data-testid": "auto-transfer-memo-input" }}
        />
      )}
      <Button
        variant="contained"
        disabled={!amountOk || !targetOk || !fromAccountId}
        onClick={() => setConfirming(true)}
        data-testid="auto-transfer-submit"
        sx={{ marginTop: 1 }}
      >
        자동이체 등록
      </Button>
      {error && (
        <Alert severity="error" data-testid="auto-transfer-error" sx={{ marginTop: 1 }}>
          {error}
        </Alert>
      )}
      {done && (
        <Alert severity="success" data-testid="auto-transfer-done" sx={{ marginTop: 1 }}>
          {done}
        </Alert>
      )}

      <Typography component="h3" variant="subtitle1" sx={{ marginTop: 3 }}>
        내 자동이체
      </Typography>
      {autoTransfers?.length === 0 && (
        <Typography variant="body2" color="textSecondary" data-testid="auto-transfer-empty">
          등록한 자동이체가 없습니다
        </Typography>
      )}
      <List data-testid="auto-transfer-list">
        {autoTransfers?.map((auto) => (
          <ListItem key={auto.id} data-testid={`auto-transfer-item-${auto.id}`} disableGutters>
            <ListItemText
              primary={`${KIND_NAMES[auto.kind]} · ${auto.targetName}`}
              secondary={`매월 ${auto.dayOfMonth}일 · ${formatAmount(auto.amount)} · ${auto.memo}`}
            />
            <Typography
              variant="body2"
              color={auto.status === "active" ? "textPrimary" : "textSecondary"}
              data-testid={`auto-transfer-status-${auto.id}`}
              sx={{ flexShrink: 0, marginX: 2 }}
            >
              {auto.status === "active"
                ? `다음 실행일 ${auto.nextRunOn}`
                : STATUS_NAMES[auto.status]}
            </Typography>
            <Button
              size="small"
              onClick={() => setShowingRuns(auto)}
              data-testid={`auto-transfer-runs-${auto.id}`}
            >
              내역
            </Button>
            {auto.status === "active" && (
              <Button
                size="small"
                color="error"
                onClick={() => cancel(auto.id)}
                data-testid={`auto-transfer-cancel-${auto.id}`}
              >
                해지
              </Button>
            )}
          </ListItem>
        ))}
      </List>

      <PasswordConfirmDialog
        open={confirming}
        title="자동이체를 등록하겠습니까?"
        summary={`매월 ${dayOfMonth}일에 ${formatAmount((amountOk ? amount : 0) * 100)}를 보냅니다. 실행할 때는 비밀번호를 묻지 않습니다.`}
        confirmLabel="등록"
        testIdPrefix="auto-transfer-confirm"
        onClose={() => setConfirming(false)}
        onConfirm={register}
      />
      {showingRuns && (
        <AutoTransferRunsDialog
          autoTransfer={showingRuns}
          onClose={() => setShowingRuns(undefined)}
        />
      )}
    </Paper>
  );
};

export default AutoTransfersContainer;
