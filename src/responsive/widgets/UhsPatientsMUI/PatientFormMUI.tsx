import type { PatientFields } from '@/api/patients';
import { usePatientForm } from '@/pages/dashboard/widgets/shared/usePatientForm';
import { FormActionsMUI, FormErrorMUI, FormMUI, FormSectionMUI } from '../shared/FormMUI';
import { MedicalFieldsMUI, PersonalFieldsMUI } from './PatientFieldsMUI';

// A new patient: the desktop PatientForm in MUI, on the same usePatientForm.
// An existing one is edited per section (PersonalDataMUI,
// MedicalEmergencyFormMUI).
function PatientFormMUI({ onSubmit }: { onSubmit: (fields: PatientFields) => Promise<void> }) {
  const form = usePatientForm(null, onSubmit);
  return (
    <FormMUI onSubmit={(e) => void form.submit(e)}>
      <FormSectionMUI legend="Personal data">
        <PersonalFieldsMUI form={form} />
      </FormSectionMUI>
      <FormSectionMUI legend="Medical emergency">
        <MedicalFieldsMUI form={form} />
      </FormSectionMUI>
      <FormActionsMUI submitLabel="Create" canSubmit busy={form.busy} />
      <FormErrorMUI error={form.error} onClose={() => form.setError(null)} />
    </FormMUI>
  );
}

export default PatientFormMUI;
