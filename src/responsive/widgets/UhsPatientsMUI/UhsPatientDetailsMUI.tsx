import Button from '@mui/material/Button';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import {
  formatPatientName,
  isInbound,
  type Patient,
  patientRemovalTexts,
  type PatientStay,
  stayArrivalLabel,
  stayEndLabel,
} from '@/api/patients';
import CollapsibleSectionMUI from '../shared/CollapsibleSectionMUI';
import { RevokeDialogMUI } from '../shared/DialogsMUI';
import { MutedMUI } from '../shared/FormMUI';
import { useArrive } from './useArrive';

const when = (ts: string) => new Date(ts).toLocaleString();

// Below the patient's sections on the UHS view: Arrived while it is inbound
// (also at the top of the page, with Check out: UhsPatientActionsMUI), its
// stays (from, arrived, to, by whom, how it ended; collapsed at first), and
// Remove from UHS for one assigned in error or that never came, which asks for
// the reason.
function UhsPatientDetailsMUI({
  patient: p,
  stays,
  canEdit,
  onRemove,
  onArrive,
}: {
  patient: Patient;
  stays: readonly PatientStay[];
  canEdit: boolean;
  onRemove: (reason: string) => Promise<void>;
  onArrive: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const { arriving, error, arrive } = useArrive(onArrive);
  return (
    <Stack spacing={2} sx={{ mt: 1 }}>
      {isInbound(p) && p.uhs ? (
        <div>
          <MutedMUI>
            Inbound to {p.uhs.name}, assigned {when(p.uhs.since)}.
          </MutedMUI>
          <Button
            variant="contained"
            sx={{ mt: 1 }}
            disabled={!canEdit || arriving}
            onClick={() => void arrive()}
          >
            Arrived
          </Button>
          {error ? (
            <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>
              {error}
            </Typography>
          ) : null}
        </div>
      ) : null}
      <CollapsibleSectionMUI id="uhs-stays" title="UHS stays">
        {stays.length === 0 ? (
          <MutedMUI>None.</MutedMUI>
        ) : (
          <List dense disablePadding>
            {stays.map((s) => (
              <ListItem key={s.id} disableGutters>
                <ListItemText
                  primary={s.uhs_name}
                  secondary={`${when(s.assigned_at)} – ${s.released_at ? when(s.released_at) : 'now'} · ${s.created_by} · arrived: ${stayArrivalLabel(s, when)}${stayEndLabel(s) ? ` · ${stayEndLabel(s)}` : ''}`}
                />
              </ListItem>
            ))}
          </List>
        )}
      </CollapsibleSectionMUI>
      {p.uhs && (
        <div>
          <Button
            variant="outlined"
            color="error"
            disabled={!canEdit}
            onClick={() => setConfirm(true)}
          >
            Remove from {p.uhs.name}
          </Button>
        </div>
      )}
      {confirm && p.uhs && (
        <RevokeDialogMUI
          {...patientRemovalTexts.release}
          note={`The patient leaves ${p.uhs.name} and this list. ${patientRemovalTexts.release.note}`}
          subject={formatPatientName(p)}
          onRevoke={onRemove}
          onCancel={() => setConfirm(false)}
        />
      )}
    </Stack>
  );
}

export default UhsPatientDetailsMUI;
