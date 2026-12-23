import type { Mission } from '@/api/missions';
import type { Report, Signature } from '@/api/reports';
import { FormError, SectionText, compactControls, sectionStack } from '@/components/form';
import Spinner from '@/components/Spinner';
import { useDashboard } from '@/pages/dashboard/dashboardContext';
import { formatTime } from '../shared/logbookEntries';
import { EmptyState } from '../shared/WidgetStates';
import table from '../shared/CatalogManager.module.scss';
import CreateReportDialog from './CreateReportDialog';
import { type SignedFilter, useReportsWidget } from './Reports.ts';
import ShareReportDialog from './ShareReportDialog';
import SignReportDialog from './SignReportDialog';
import { missionName, shareNames, userById, userByName, type Users } from './reportHelpers';
import styles from './Reports.module.scss';

// The reports the caller may see: admins all, anyone else the ones they
// created, sign, or that are shared with them or their groups. The report's
// creator or an admin uploads the signed PDF, once, and shares it. PDFs open
// in a window, as they need the token.
function ReportsWidget() {
  const { selectedId } = useDashboard();
  const {
    readOnly,
    missions,
    userList,
    users,
    missionFilter,
    setMissionFilter,
    signedFilter,
    setSignedFilter,
    reports,
    error,
    setError,
    finished,
    createMissionId,
    creating,
    setCreating,
    signing,
    setSigning,
    sharing,
    setSharing,
    canSign,
    canShare,
    openPdf,
    created,
    done,
  } = useReportsWidget(selectedId);

  return (
    <div className={sectionStack}>
      <SectionText>
        Stored mission reports: the PDF and the data it was made from. Whoever created a report, or
        an admin, uploads its signed PDF once and may share it with users or groups.
      </SectionText>
      <div className={`${styles.filters} ${compactControls}`}>
        <select
          aria-label="Mission"
          value={missionFilter}
          onChange={(e) => setMissionFilter(e.target.value)}
        >
          <option value="">All missions</option>
          {missionFilter !== '' && !finished.some((m) => m.id === missionFilter) && (
            <option value={missionFilter}>{missionName(missions.byId, missionFilter)}</option>
          )}
          {finished.map((m) => (
            <option key={m.id} value={m.id}>
              {m.occurred_event}
            </option>
          ))}
        </select>
        <select
          aria-label="Signed"
          value={signedFilter}
          onChange={(e) => setSignedFilter(e.target.value as SignedFilter)}
        >
          <option value="all">Signed and unsigned</option>
          <option value="signed">Signed</option>
          <option value="unsigned">Unsigned</option>
        </select>
        <button
          type="button"
          className="btn primary"
          disabled={readOnly}
          onClick={() => setCreating(true)}
        >
          Create report
        </button>
      </div>
      {reports.loading ? (
        <Spinner compact />
      ) : reports.items.length === 0 ? (
        <EmptyState className="">No reports.</EmptyState>
      ) : (
        <ReportTable
          reports={reports.items}
          missions={missions.byId}
          users={users}
          canSign={canSign}
          canShare={canShare}
          onSign={setSigning}
          onShare={setSharing}
          onOpen={openPdf}
        />
      )}
      <FormError error={error} onClose={() => setError(null)} />
      {creating && (
        <CreateReportDialog
          missions={missions.items}
          missionId={createMissionId}
          onCreated={created}
          onClose={() => setCreating(false)}
        />
      )}
      {signing && (
        <SignReportDialog
          report={signing}
          event={missionName(missions.byId, signing.mission)}
          users={userList}
          onSigned={done}
          onClose={() => setSigning(null)}
        />
      )}
      {sharing && (
        <ShareReportDialog
          report={sharing}
          event={missionName(missions.byId, sharing.mission)}
          users={userList}
          onShared={done}
          onClose={() => setSharing(null)}
        />
      )}
    </div>
  );
}

function ReportTable({
  reports,
  missions,
  users,
  canSign,
  canShare,
  onSign,
  onShare,
  onOpen,
}: {
  reports: readonly Report[];
  missions: ReadonlyMap<string, Mission>;
  users: Users;
  canSign: (r: Report) => boolean;
  canShare: (r: Report) => boolean;
  onSign: (r: Report) => void;
  onShare: (r: Report) => void;
  onOpen: (r: Report, signed?: boolean) => void;
}) {
  return (
    <div className={table.tableWrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Mission</th>
            <th>Created</th>
            <th>Signatures</th>
            <th>
              <span className={table.hidden}>Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id}>
              <td>{missionName(missions, r.mission)}</td>
              <td className={table.meta}>
                {formatTime(r.created_at)}
                <br />
                {userByName(users, r.created_by)}
                <Shares report={r} users={users} />
              </td>
              <td>
                {r.signed === null ? (
                  <span className="muted">Unsigned</span>
                ) : (
                  <Signatures signatures={r.signed.signatures} users={users} />
                )}
              </td>
              <td className={table.actions}>
                <span className="row">
                  <button type="button" className="btn" onClick={() => onOpen(r)}>
                    PDF
                  </button>
                  {r.signed !== null ? (
                    <button type="button" className="btn" onClick={() => onOpen(r, true)}>
                      Signed PDF
                    </button>
                  ) : (
                    canSign(r) && (
                      <button type="button" className="btn" onClick={() => onSign(r)}>
                        Upload signed
                      </button>
                    )
                  )}
                  {canShare(r) && (
                    <button type="button" className="btn" onClick={() => onShare(r)}>
                      Share
                    </button>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Shares({ report, users }: { report: Report; users: Users }) {
  const names = shareNames(report, users);
  if (names.length === 0) return null;
  return <div className={styles.shared}>Shared with {names.join(', ')}</div>;
}

function Signatures({ signatures, users }: { signatures: Signature[]; users: Users }) {
  return (
    <ul className={styles.signatures}>
      {signatures.map((s, i) => (
        <li key={i}>
          {s.user_id !== null ? userById(users, s.user_id) : s.name}
          {s.user_id === null && <span className={styles.external}> (external)</span>}
          {' · '}
          {formatTime(s.signed_at)}
        </li>
      ))}
    </ul>
  );
}

export default ReportsWidget;
