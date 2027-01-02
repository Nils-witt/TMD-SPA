import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { formatPatientName, isInbound, type Patient } from '@/api/patients';
import { ConfirmDialogMUI } from '../shared/DialogsMUI';
import { useArrive } from './useArrive';

// At the top of the UHS view's patient page: Arrived while the patient is
// inbound, and Check out for one that was there and leaves now (disabled while
// blocked, e.g. inbound).
function UhsPatientActionsMUI({
  patient: p,
  canArrive,
  checkoutBlocked,
  onArrive,
  onCheckout,
}: {
  patient: Patient;
  canArrive: boolean;
  checkoutBlocked: string | null;
  onArrive: () => Promise<void>;
  onCheckout: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const { arriving, error, arrive } = useArrive(onArrive);
  if (!p.uhs) return null;

  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        {isInbound(p) ? (
          <Button
            variant="contained"
            disabled={!canArrive || arriving}
            onClick={() => void arrive()}
          >
            Arrived
          </Button>
        ) : null}
        <Button
          variant="contained"
          disabled={checkoutBlocked !== null}
          onClick={() => setConfirm(true)}
          sx={{ whiteSpace: 'nowrap' }}
        >
          Check out
        </Button>
      </Stack>
      {error ? (
        <Typography role="alert" color="error" variant="body2" sx={{ mt: 1, textAlign: 'right' }}>
          {error}
        </Typography>
      ) : null}
      {confirm ? (
        <ConfirmDialogMUI
          title="Check out patient"
          message={`${formatPatientName(p)} was in ${p.uhs.name} and leaves now. The stay ends and the patient leaves this list.`}
          confirmLabel="Check out"
          onConfirm={onCheckout}
          onCancel={() => setConfirm(false)}
        />
      ) : null}
    </Box>
  );
}

export default UhsPatientActionsMUI;
