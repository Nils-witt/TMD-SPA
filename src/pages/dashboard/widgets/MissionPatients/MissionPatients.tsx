import { useState } from 'react';
import { useCloudUnavailable, useReadOnly } from '@/api/connectivity';
import type { MissionUnit } from '@/api/missionUnits';
import { usePatients, patientsUnavailable } from '@/api/patients';
import { scopeKey, useTable } from '@/api/replica';
import { useHasPermission, useSessionUhs } from '@/app/session';
import { FormError, sectionStack } from '@/components/form';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { useSelectedMission } from '@/data/selectedMissionContext';
import { usePatientRowMenu } from '../shared/PatientRowMenu';
import PatientTable from '../shared/PatientTable';
import WidgetActionBar, { WidgetAction } from '../shared/WidgetActionBar';
import { EmptyState, NoMission } from '../shared/WidgetStates';
import TransportUnitSelect from './TransportUnitSelect';

// The selected mission's patients, closed missions included. Unlike every
// other mission widget, a closed mission's patients stay editable; only their
// links to it are frozen, so a closed mission offers no New or Link. New
// Patient and a row open the Patient widget in a window, Link Existing the
// LinkPatient widget. A row's context menu assigns the patient to an UHS of
// the session's scope or removes it from its UHS. The Transport column sets
// which of the mission's units transports the patient.
// At the cloud only: neither this browser nor a local cache keeps patients.
function MissionPatients() {
  const { mission } = useSelectedMission();
  const readOnly = useReadOnly();
  const unavailable = useCloudUnavailable();
  const canEdit = useHasPermission('patients.edit') && !readOnly;
  const open = mission !== null && mission.status !== 'closed';
  const list = usePatients(mission && !unavailable ? { mission: mission.id, closed: true } : null);
  const { openWidget } = useWidgetWindows();
  const menu = usePatientRowMenu();
  const uhsSession = useSessionUhs() !== null;
  const canSetUnit = open && canEdit && !uhsSession;
  // Only to choose from: a patient names its own transport unit.
  const units = useTable<MissionUnit>(canSetUnit ? scopeKey('mission_units', mission.id) : null);
  const [unitError, setUnitError] = useState<string | null>(null);

  const actions = (
    <WidgetActionBar label="Patient actions">
      <WidgetAction
        disabled={!open || !canEdit}
        onClick={() => mission && openWidget('Patient', { missionId: mission.id })}
      >
        New Patient
      </WidgetAction>
      <WidgetAction
        disabled={!open || !canEdit}
        onClick={() => mission && openWidget('LinkPatient', { missionId: mission.id })}
      >
        Link Existing
      </WidgetAction>
    </WidgetActionBar>
  );

  if (unavailable) {
    return <EmptyState>{patientsUnavailable}</EmptyState>;
  }
  if (mission === null) {
    return (
      <>
        {actions}
        <NoMission className="mt" />
      </>
    );
  }
  const patients = list.data ?? [];

  return (
    <div className={sectionStack}>
      {actions}
      <div>
        {list.data === undefined && list.error === null ? (
          <Spinner compact />
        ) : patients.length === 0 ? (
          <EmptyState className="">No patients.</EmptyState>
        ) : (
          <PatientTable
            patients={patients}
            showUhs
            transport={(p) => (
              <TransportUnitSelect
                patient={p}
                missionId={mission.id}
                units={units.items}
                readOnly={!canSetUnit}
                onResult={(err) => {
                  setUnitError(err);
                  void list.reload();
                }}
              />
            )}
            rowMenu={menu.rowMenu}
            onPick={(p) => openWidget('Patient', { patientId: p.id })}
          />
        )}
      </div>
      <FormError error={list.error} onClose={() => void list.reload()} />
      <FormError error={unitError} onClose={() => setUnitError(null)} />
      <FormError error={menu.error} onClose={menu.clearError} />
      {menu.dialog}
    </div>
  );
}

export default MissionPatients;
