import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { localDate, type Patient, patientAge, type PatientFields } from '@/api/patients';
import { useNow } from '@/app/useNow';
import { usePatientForm } from '@/pages/dashboard/widgets/shared/usePatientForm';
import CollapsibleSectionMUI from '../shared/CollapsibleSectionMUI';
import { DialogShell } from '../shared/DialogsMUI';
import { FormErrorMUI, FormSectionMUI } from '../shared/FormMUI';
import { PersonalFieldsMUI } from './PatientFieldsMUI';

type Save = (fields: Partial<PatientFields>) => Promise<void>;

const personalKeys = ['first_name', 'last_name', 'birth_date'] as const;

// The Personal data section of the UHS view's patient page: read-only, so it
// is not changed by accident, with Edit opening a dialog.
function PersonalDataMUI({
  patient: p,
  canEdit,
  onSave,
}: {
  patient: Patient;
  canEdit: boolean;
  onSave: Save;
}) {
  const [editing, setEditing] = useState(false);
  const today = localDate(new Date(useNow(60_000)));
  const age = patientAge(p.birth_date, today);
  // The time makes it local; a bare date is UTC and may show the day before.
  const birthDate = p.birth_date && new Date(`${p.birth_date}T00:00`).toLocaleDateString();
  return (
    <CollapsibleSectionMUI id="patient-personal" title="Personal data" defaultExpanded>
      <Box
        component="dl"
        sx={{
          m: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))',
          gap: 1.5,
        }}
      >
        <Value label="Last name" value={p.last_name} />
        <Value label="First name" value={p.first_name} />
        <Value
          label="Birth date"
          value={birthDate && (age === null ? birthDate : `${birthDate} (${age} years)`)}
        />
      </Box>
      {canEdit ? (
        <Button
          variant="outlined"
          sx={{ mt: 1.5 }}
          aria-label="Edit personal data"
          onClick={() => setEditing(true)}
        >
          Edit
        </Button>
      ) : null}
      {editing && canEdit ? (
        // Keyed by its own values, so an arrival or a category saved elsewhere
        // keeps what is typed, while a change of these fields is not overwritten.
        <EditPersonalDataDialog
          key={JSON.stringify([p.first_name, p.last_name, p.birth_date])}
          patient={p}
          onSave={async (fields) => {
            await onSave(fields);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : null}
    </CollapsibleSectionMUI>
  );
}

function Value({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <Typography component="dt" variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
        {value || '–'}
      </Typography>
    </div>
  );
}

function EditPersonalDataDialog({
  patient,
  onSave,
  onCancel,
}: {
  patient: Patient;
  onSave: Save;
  onCancel: () => void;
}) {
  const form = usePatientForm(
    patient,
    ({ first_name, last_name, birth_date }) => onSave({ first_name, last_name, birth_date }),
    false,
    personalKeys,
  );
  const cancel = () => {
    if (!form.busy) onCancel();
  };
  return (
    <DialogShell title="Edit personal data" onCancel={cancel} onSubmit={(e) => void form.submit(e)}>
      {/* The title leaves no top padding, which would clip the fields' labels. */}
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ pt: 1 }}>
          <FormSectionMUI disabled={form.busy}>
            <PersonalFieldsMUI form={form} disabled={form.busy} />
          </FormSectionMUI>
        </Box>
        <FormErrorMUI error={form.error} onClose={() => form.setError(null)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={cancel} disabled={form.busy}>
          Cancel
        </Button>
        <Button type="submit" variant="contained" disabled={form.busy || !form.dirty}>
          Save
        </Button>
      </DialogActions>
    </DialogShell>
  );
}

export default PersonalDataMUI;
