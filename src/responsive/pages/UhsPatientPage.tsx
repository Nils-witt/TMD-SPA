import { lazy, type ReactNode, Suspense, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '@/api/client';
import { useReadOnly } from '@/api/connectivity';
import {
  checkoutBlocker,
  criticalCategoryLabel,
  criticalCategoryOf,
  formatPatientName,
  patientPath,
  patientsApi,
  type PatientFields,
  usePatient,
  usePatientStays,
  patientsUnavailable,
} from '@/api/patients';
import { useResourceCache } from '@/api/resource';
import {
  inboundMissions,
  patientTransportPath,
  patientTransportsPath,
  transportBlocker,
  transportsApi,
  usePatientTransports,
} from '@/api/transports';
import { useHasPermission, useSessionUhs } from '@/app/session';
import Alert from '@/components/Alert';
import Spinner from '@/components/Spinner';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import { responsivePaths } from '../paths';
import styles from './MissionPage.module.scss';
import patientStyles from './UhsPatientPage.module.scss';

const MedicalEmergencyFormMUI = lazy(
  () => import('../widgets/UhsPatientsMUI/MedicalEmergencyFormMUI'),
);
const PersonalDataMUI = lazy(() => import('../widgets/UhsPatientsMUI/PersonalDataMUI'));
const UhsPatientActionsMUI = lazy(() => import('../widgets/UhsPatientsMUI/UhsPatientActionsMUI'));
const UhsPatientDetailsMUI = lazy(() => import('../widgets/UhsPatientsMUI/UhsPatientDetailsMUI'));
const UhsTransportMUI = lazy(() => import('../widgets/UhsPatientsMUI/UhsTransportMUI'));

// One patient of the session's UHS: its personal data (read-only, edited in a
// dialog), its medical emergency (a form), its transports (the missions in and
// out, Request transport), its stays (every section collapses, transports and
// stays are at first), Arrived while it is inbound, Check out and Remove from
// UHS. After either of the last two it is out of the session's sight, so the
// page returns to the list. So does a patient removed elsewhere (404). A bar at the right edge has the color of the saved
// triage category; none while it is not set.
function UhsPatientPage() {
  const { id = '' } = useParams();
  const uhs = useSessionUhs();
  const readOnly = useReadOnly();
  const canEdit = useHasPermission('patients.edit') && !readOnly;
  const patient = usePatient(readOnly ? null : id);
  const stays = usePatientStays(readOnly ? null : id);
  const transports = usePatientTransports(readOnly ? null : id);
  const cache = useResourceCache();
  const navigate = useNavigate();
  // Removed from the UHS elsewhere (or deleted): out of this session's sight.
  const gone = patient.error !== null && patient.data === undefined;
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => void navigate(responsivePaths.uhs, { replace: true }), 2000);
    return () => clearTimeout(t);
  }, [gone, navigate]);

  const toolbar = (action?: ReactNode) => (
    <div className={styles.toolbar}>
      <Link to={responsivePaths.uhs} className={styles.back}>
        <SymbolIcon name="arrow_back" />
        {uhs?.name ?? 'UHS'}
      </Link>
      {action}
    </div>
  );

  if (readOnly) {
    return (
      <div className={styles.page}>
        {toolbar()}
        <p>{patientsUnavailable}</p>
      </div>
    );
  }
  const p = patient.data;
  if (p === undefined) {
    return (
      <div className={styles.page}>
        {toolbar()}
        {gone ? (
          <Alert severity="warning">The patient is no longer in this UHS.</Alert>
        ) : (
          <Spinner />
        )}
      </div>
    );
  }

  const requests = transports.data;
  const category = criticalCategoryOf(p);
  const save = async (fields: Partial<PatientFields>) => {
    const saved = await patientsApi.patch(p, fields);
    cache.put(patientPath(saved.id), saved);
  };
  const arrive = async () => {
    const saved = await patientsApi.arriveUhs(p.id);
    cache.put(patientPath(saved.id), saved);
    void stays.reload();
  };
  const checkout = async () => {
    try {
      await patientsApi.checkoutUhs(p.id);
    } catch (err) {
      // Already out of the UHS (removed or checked out elsewhere).
      if (!(err instanceof ApiError && err.status === 404)) throw err;
    }
    void navigate(responsivePaths.uhs, { replace: true });
  };
  return (
    <div className={patientStyles.frame}>
      {category === 'not_set' ? null : (
        <div
          className={patientStyles.categoryBar}
          data-category={category}
          role="img"
          aria-label={`Category: ${criticalCategoryLabel(category)}`}
        />
      )}
      <div className={styles.page}>
        {toolbar(
          <Suspense fallback={null}>
            <UhsPatientActionsMUI
              patient={p}
              canArrive={canEdit}
              checkoutBlocked={checkoutBlocker(p, { canEdit, readOnly })}
              onArrive={arrive}
              onCheckout={checkout}
            />
          </Suspense>,
        )}
        <h1 className={styles.title}>{formatPatientName(p)}</h1>
        <div className={styles.details}>
          <Suspense fallback={<Spinner />}>
            <PersonalDataMUI patient={p} canEdit={canEdit} onSave={save} />
            <MedicalEmergencyFormMUI patient={p} disabled={!canEdit} onSave={save} />
            <UhsTransportMUI
              inbound={inboundMissions(p, requests ?? [])}
              requests={requests}
              error={transports.error}
              blocked={transportBlocker(p, requests && (requests[0] ?? null), {
                canEdit,
                readOnly,
              })}
              onOpen={() => void navigate(responsivePaths.uhsTransport(p.id))}
              onRequest={async (missionType) => {
                const r = await transportsApi.request(p.id, missionType);
                cache.put(patientTransportPath(p.id), r);
                cache.put(patientTransportsPath(p.id), [r, ...(requests ?? [])]);
                void navigate(responsivePaths.uhsTransport(p.id));
              }}
            />
            <UhsPatientDetailsMUI
              patient={p}
              stays={stays.data ?? []}
              canEdit={canEdit}
              onArrive={arrive}
              onRemove={async (reason) => {
                try {
                  await patientsApi.releaseUhs(p.id, reason);
                } catch (err) {
                  if (!(err instanceof ApiError && err.status === 404)) throw err;
                }
                void navigate(responsivePaths.uhs, { replace: true });
              }}
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

export default UhsPatientPage;
