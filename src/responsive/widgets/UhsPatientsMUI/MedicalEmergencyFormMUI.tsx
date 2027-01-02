import type { Patient, PatientFields } from '@/api/patients';
import { usePatientForm } from '@/pages/dashboard/widgets/shared/usePatientForm';
import CollapsibleSectionMUI from '../shared/CollapsibleSectionMUI';
import { FormActionsMUI, FormErrorMUI, FormMUI, FormSectionMUI } from '../shared/FormMUI';
import { MedicalFieldsMUI } from './PatientFieldsMUI';

type Props = {
  patient: Patient;
  disabled: boolean;
  onSave: (fields: Partial<PatientFields>) => Promise<void>;
};

const medicalKeys = ['event', 'critical_category', 'medical_category'] as const;

// The Medical emergency section of the UHS view's patient page.
function MedicalEmergencyFormMUI(props: Props) {
  const p = props.patient;
  return (
    <CollapsibleSectionMUI id="patient-medical" title="Medical emergency" defaultExpanded>
      {/* Keyed by its own values, not the patient's version, so saving the
          personal data or an arrival keeps what is typed here. */}
      <MedicalForm
        key={JSON.stringify([p.id, p.event, p.critical_category, p.medical_category])}
        {...props}
      />
    </CollapsibleSectionMUI>
  );
}

function MedicalForm({ patient, disabled, onSave }: Props) {
  const form = usePatientForm(
    patient,
    // Only its own fields: the rest of the draft may be older than the patient.
    ({ event, critical_category, medical_category }) =>
      onSave({ event, critical_category, medical_category }),
    disabled,
    medicalKeys,
  );
  return (
    <FormMUI onSubmit={(e) => void form.submit(e)}>
      <FormSectionMUI disabled={disabled}>
        <MedicalFieldsMUI form={form} disabled={disabled} />
      </FormSectionMUI>
      <FormActionsMUI
        submitLabel="Save"
        canSubmit={form.dirty}
        busy={form.busy}
        hidden={disabled}
        dirty={form.dirty}
        onDiscard={form.reset}
      />
      <FormErrorMUI error={form.error} onClose={() => form.setError(null)} />
    </FormMUI>
  );
}

export default MedicalEmergencyFormMUI;
