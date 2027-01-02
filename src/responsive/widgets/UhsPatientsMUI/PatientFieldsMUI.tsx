import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { patientCriticalCategories, patientTextMax } from '@/api/patients';
import { useMedicalCategoryOptions } from '@/pages/dashboard/widgets/shared/medicalCategoryOptions';
import type { usePatientForm } from '@/pages/dashboard/widgets/shared/usePatientForm';
import { FieldRowMUI } from '../shared/FormMUI';

type Props = {
  form: Pick<ReturnType<typeof usePatientForm>, 'draft' | 'set' | 'today'>;
  disabled?: boolean;
};

const textProps = { htmlInput: { maxLength: patientTextMax } };

export function PersonalFieldsMUI({ form: { draft, set, today }, disabled }: Props) {
  return (
    <>
      <FieldRowMUI>
        <TextField
          label="Last name"
          value={draft.last_name}
          disabled={disabled}
          autoComplete="off"
          slotProps={textProps}
          onChange={(e) => set('last_name')(e.target.value)}
        />
        <TextField
          label="First name"
          value={draft.first_name}
          disabled={disabled}
          autoComplete="off"
          slotProps={textProps}
          onChange={(e) => set('first_name')(e.target.value)}
        />
      </FieldRowMUI>
      <FieldRowMUI>
        <TextField
          label="Birth date"
          type="date"
          value={draft.birth_date}
          disabled={disabled}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }}
          onChange={(e) => set('birth_date')(e.target.value)}
        />
      </FieldRowMUI>
    </>
  );
}

export function MedicalFieldsMUI({ form: { draft, set }, disabled }: Props) {
  const medical = useMedicalCategoryOptions(draft.medical_category);
  return (
    <>
      <TextField
        label="Event"
        value={draft.event}
        disabled={disabled}
        autoComplete="off"
        slotProps={textProps}
        onChange={(e) => set('event')(e.target.value)}
      />
      <FieldRowMUI>
        <TextField
          select
          label="Category"
          value={draft.critical_category}
          disabled={disabled}
          onChange={(e) => set('critical_category')(e.target.value)}
        >
          {patientCriticalCategories.map((c) => (
            <MenuItem key={c.value} value={c.value}>
              {c.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Medical category"
          value={draft.medical_category}
          disabled={disabled}
          error={medical.error !== null}
          helperText={medical.error ?? undefined}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
          onChange={(e) => set('medical_category')(e.target.value)}
        >
          {medical.options.map((o) => (
            <MenuItem key={o.value} value={o.value} sx={{ pl: 2 + o.depth * 2 }}>
              {o.label}
            </MenuItem>
          ))}
        </TextField>
      </FieldRowMUI>
    </>
  );
}
