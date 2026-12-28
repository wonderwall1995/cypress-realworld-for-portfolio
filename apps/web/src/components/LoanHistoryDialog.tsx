import React, { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  Typography,
} from "@mui/material";
import { formatAmount, Loan, LoanRepayment } from "@rwa/shared";
import { httpClient } from "../utils/asyncUtils";
import { API_BASE } from "../utils/apiUtils";
import { apiErrorText } from "../utils/apiErrors";

interface Props {
  loan: Loan;
  onClose: () => void;
}

/** What was paid back on a loan, the newest first. */
const LoanHistoryDialog: React.FC<Props> = ({ loan, onClose }) => {
  const [repayments, setRepayments] = useState<LoanRepayment[] | undefined>();
  const [error, setError] = useState("");

  useEffect(() => {
    httpClient
      .get(`${API_BASE}/loans/${loan.id}/repayments`)
      .then((resp) => setRepayments(resp.data.repayments))
      .catch((e) => setError(apiErrorText(e, "상환 내역을 불러오지 못했습니다.")));
  }, [loan.id]);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" data-testid="loan-history-dialog">
      <DialogTitle>상환 내역</DialogTitle>
      <DialogContent>
        <Typography variant="body2" gutterBottom data-testid="loan-history-summary">
          {loan.bankName} {loan.accountNumber} · 원금 {formatAmount(loan.amount)} · 이자{" "}
          {formatAmount(loan.interest)}
        </Typography>
        {error && (
          <Alert severity="error" data-testid="loan-history-error">
            {error}
          </Alert>
        )}
        {repayments?.length === 0 && (
          <Typography variant="body2" color="textSecondary" data-testid="loan-history-empty">
            상환한 내역이 없습니다
          </Typography>
        )}
        <List data-testid="loan-history-list">
          {repayments?.map((r) => (
            <ListItem key={r.id} disableGutters data-testid={`loan-history-item-${r.id}`}>
              <ListItemText
                primary={`${formatAmount(r.amount)} (원금 ${formatAmount(r.principal)}, 이자 ${formatAmount(r.interest)})`}
                secondary={`${new Date(r.createdAt).toLocaleString("ko-KR")} · 남은 상환액 ${formatAmount(r.remainingAfter)}`}
              />
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} data-testid="loan-history-close">
          닫기
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default LoanHistoryDialog;
