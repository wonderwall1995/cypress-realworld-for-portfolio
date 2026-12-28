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
import { AutoTransfer, AutoTransferRun, formatAmount } from "@rwa/shared";
import { httpClient } from "../utils/asyncUtils";
import { API_BASE } from "../utils/apiUtils";
import { apiErrorText } from "../utils/apiErrors";

interface Props {
  autoTransfer: AutoTransfer;
  onClose: () => void;
}

/** What an automatic transfer did, the newest day first: the money that moved, or why it did not. */
const AutoTransferRunsDialog: React.FC<Props> = ({ autoTransfer, onClose }) => {
  const [runs, setRuns] = useState<AutoTransferRun[] | undefined>();
  const [error, setError] = useState("");

  useEffect(() => {
    httpClient
      .get(`${API_BASE}/autoTransfers/${autoTransfer.id}/runs`)
      .then((resp) => setRuns(resp.data.runs))
      .catch((e) => setError(apiErrorText(e, "실행 내역을 불러오지 못했습니다.")));
  }, [autoTransfer.id]);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" data-testid="auto-transfer-runs-dialog">
      <DialogTitle>자동이체 실행 내역</DialogTitle>
      <DialogContent>
        <Typography variant="body2" gutterBottom>
          {autoTransfer.targetName}
        </Typography>
        {error && (
          <Alert severity="error" data-testid="auto-transfer-runs-error">
            {error}
          </Alert>
        )}
        {runs?.length === 0 && (
          <Typography variant="body2" color="textSecondary" data-testid="auto-transfer-runs-empty">
            아직 실행한 내역이 없습니다
          </Typography>
        )}
        <List data-testid="auto-transfer-runs-list">
          {runs?.map((run) => (
            <ListItem key={run.id} disableGutters data-testid={`auto-transfer-run-${run.id}`}>
              <ListItemText
                primary={`${run.dueOn} · ${formatAmount(run.amount)} · ${run.status === "completed" ? "완료" : "실패"}`}
                secondary={
                  run.reason && apiErrorText({ message: run.reason }, "이체하지 못했습니다")
                }
                primaryTypographyProps={{
                  color: run.status === "completed" ? "success.main" : "error.main",
                }}
              />
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} data-testid="auto-transfer-runs-close">
          닫기
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AutoTransferRunsDialog;
