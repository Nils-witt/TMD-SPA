import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import type { ReactNode } from 'react';
import {
  type Patient,
  patientCriticalCategories,
  type PatientFields,
  patientTextMax,
} from '@/api/patients';
import { useMedicalCategoryOptions } from '@/pages/dashboard/widgets/shared/medicalCategoryOptions';
import { usePatientForm } from '@/pages/dashboard/widgets/shared/usePatientForm';
import CollapsibleSectionMUI from '../shared/CollapsibleSectionMUI';
import {
  FieldRowMUI,
  FormActionsMUI,
  FormErrorMUI,
  FormMUI,
  FormSectionMUI,
} from '../shared/FormMUI';

export type PatientFormSections = { personal: boolean; medical: boolean };

type Props = {
  // null for a new patient; the caller keys it by the patient's version.
  patient: Patient | null;
  submitLabel: string;
  disabled?: boolean;
  onSubmit: (fields: PatientFields) => Promise<void>;
  aside?: ReactNode;
  // Makes the sections collapsible: which are open. Kept by the caller, as the
  // form is remounted with every version of the patient.
  sections?: PatientFormSections;
  onSectionsChange?: (sections: PatientFormSections) => void;
};

// The desktop PatientForm in MUI, on the same usePatientForm, its fields in
// two sections (personal data, medical emergency) saved together.
function PatientFormMUI({
  patient,
  submitLabel,
  disabled,
  onSubmit,
  aside,
  sections,
  onSectionsChange,
}: Props) {
  const { draft, set, today, busy, error, setError, dirty, submit, reset } = usePatientForm(
    patient,
    onSubmit,
    disabled,
  );
  const medical = useMedicalCategoryOptions(draft.medical_category);
  const text = (key: 'first_name' | 'last_name' | 'event', label: string) => (
    <TextField
      label={label}
      value={draft[key]}
      disabled={disabled}
      autoComplete="off"
      slotProps={{ htmlInput: { maxLength: patientTextMax } }}
      onChange={(e) => set(key)(e.target.value)}
    />
  );
  const section = (key: keyof PatientFormSections, title: string, fields: ReactNode) =>
    sections ? (
      // The fieldset is inside, as a disabled one would also disable the toggle.
      <CollapsibleSectionMUI
        id={`patient-${key}`}
        title={title}
        expanded={sections[key]}
        onToggle={(open) => onSectionsChange?.({ ...sections, [key]: open })}
      >
        <FormSectionMUI disabled={disabled}>{fields}</FormSectionMUI>
      </CollapsibleSectionMUI>
    ) : (
      <FormSectionMUI legend={title} disabled={disabled}>
        {fields}
      </FormSectionMUI>
    );
  return (
    <FormMUI onSubmit={(e) => void submit(e)}>
      {section(
        'personal',
        'Personal data',
        <>
          <FieldRowMUI>
            {text('last_name', 'Last name')}
            {text('first_name', 'First name')}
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
        </>,
      )}
      {section(
        'medical',
        'Medical emergency',
        <>
          {text('event', 'Event')}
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
        </>,
      )}
      <FormActionsMUI
        submitLabel={submitLabel}
        canSubmit={!patient || dirty}
        busy={busy}
        hidden={disabled}
        dirty={dirty}
        onDiscard={patient ? reset : undefined}
        aside={aside}
      />
      <FormErrorMUI error={error} onClose={() => setError(null)} />
    </FormMUI>
  );
}

export default PatientFormMUI;
