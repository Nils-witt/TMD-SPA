import { useState } from 'react';
import type { MissionUnit } from '@/api/missionUnits';
import {
  formatPatientName,
  type Patient,
  patientsApi,
  transportUnitIn,
  transportUnitLabel,
  transportUnitOptions,
} from '@/api/patients';

type Props = {
  patient: Patient;
  missionId: string;
  // The mission's assignments, released ones included.
  units: readonly MissionUnit[];
  readOnly: boolean;
  // After a change, with null, or with why it failed.
  onResult: (error: string | null) => void;
};

// The unit that transports the patient in the mission, chosen from those on
// it; the same unit may be chosen for several patients.
function TransportUnitSelect({ patient, missionId, units, readOnly, onResult }: Props) {
  const [busy, setBusy] = useState(false);
  // An older API has no transport units.
  if (patient.transport_units === undefined) return null;
  const current = transportUnitIn(patient, missionId);
  if (readOnly) return current ? transportUnitLabel(current) : null;
  const options = transportUnitOptions(units, current);

  const choose = async (missionUnit: string) => {
    setBusy(true);
    try {
      await patientsApi.setTransportUnit(patient.id, missionId, missionUnit || null);
      onResult(null);
    } catch (err) {
      onResult(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <select
      aria-label={`Transport unit of ${formatPatientName(patient)}`}
      value={current?.mission_unit ?? ''}
      disabled={busy || options.length === 0}
      title={options.length === 0 ? 'No units are assigned to the mission.' : undefined}
      onChange={(e) => void choose(e.target.value)}
      // Else the row opens the patient.
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <option value="">None</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export default TransportUnitSelect;
