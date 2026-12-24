import { useState } from 'react';
import {
  type MissionNotice,
  type MissionUnit,
  missionUnitLabel,
  missionUnitsApi,
} from '@/api/missionUnits';
import { useReadOnly } from '@/api/connectivity';
import { useHasPermission } from '@/app/session';
import ConfirmDialog from '@/components/ConfirmDialog';
import { fmsStatusLabels } from '@/api/units';
import Chip from '@/components/Chip';
import { FormError } from '@/components/form';
import { BlockIcon, EditNoteIcon, LinkOffIcon, NotificationsIcon } from '@/components/icons';
import ContextMenu from '@/components/menu/ContextMenu';
import MenuItem from '@/components/menu/MenuItem';
import { useContextMenu } from '@/components/menu/useContextMenu';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { useCatalogs } from '@/data/catalogContext';
import { useSelectedMission } from '@/data/selectedMissionContext';
import tableStyles from '../shared/CatalogManager.module.scss';
import FmsBadge from '../shared/FmsBadge';
import { formatTime } from '../shared/logbookEntries';
import WidgetActionBar, { WidgetAction } from '../shared/WidgetActionBar';
import { EmptyState, NoMission } from '../shared/WidgetStates';
import FilterToggle from '../shared/FilterToggle';
import { useUnitFunctionFilter } from '../shared/unitFunctionFilter';
import UnitFunctionFilterSection from '../shared/UnitFunctionFilterSection';
import UnitLogEntryItem from '../shared/UnitLogEntryItem';
import type { WidgetProps } from '../widgetOptions';
import { useWidgetState } from '../widgetState';
import { type MissionUnitRow, useMissionUnits } from './missionUnits';
import styles from './MissionUnits.module.scss';
import NoticeDialog from './NoticeDialog';

const parseBool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);

// The units assigned to the selected mission, with their live FMS status.
// Released ones stay listed below, dimmed.
function MissionUnits({ options }: WidgetProps) {
  const fns = useUnitFunctionFilter(options);
  const state = useMissionUnits(useSelectedMission(), fns.filter);
  const { mission, readOnly, current, released, releasing, release } = state;
  const { openWidget } = useWidgetWindows();
  const [showReleased, setShowReleased] = useWidgetState('showReleased', true, parseBool);
  const canAlarm = useHasPermission('units.alarm');
  const noChanges = useReadOnly();
  const [alarming, setAlarming] = useState<MissionUnit | null>(null);
  const [notifying, setNotifying] = useState<{
    unit: MissionUnit;
    kind: MissionNotice['kind'];
  } | null>(null);

  const actions = (
    <WidgetActionBar label="Unit actions">
      <WidgetAction disabled={mission === null || readOnly} onClick={() => openWidget('AddUnit')}>
        Add Unit
      </WidgetAction>
      {mission !== null && <FilterToggle open={fns.showFilters} onToggle={fns.toggleFilters} />}
      <WidgetAction pressed={showReleased} onClick={() => setShowReleased((v) => !v)}>
        Released
      </WidgetAction>
    </WidgetActionBar>
  );

  if (mission === null) {
    return (
      <>
        {actions}
        <NoMission className="mt" />
      </>
    );
  }
  const rows = showReleased ? [...current, ...released] : current;
  return (
    <>
      {actions}
      {fns.showFilters && (
        <UnitFunctionFilterSection
          functions={state.functions}
          filter={fns.filter}
          onChange={fns.setFilter}
        />
      )}
      {state.loading ? null : rows.length === 0 ? (
        <EmptyState>
          {fns.activeFilters > 0
            ? 'No matching units.'
            : released.length > 0
              ? 'No units assigned any more.'
              : 'No units assigned.'}
        </EmptyState>
      ) : (
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Status</th>
                <th>Assigned</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Row
                  key={r.assignment.id}
                  row={r}
                  missionId={mission.id}
                  canRelease={!readOnly}
                  releasing={releasing === r.assignment.id}
                  onRelease={() => release(r.assignment)}
                  // Alarming and notifying need units.alarm, not missions.edit, so not readOnly.
                  canAlarm={canAlarm && !noChanges && mission.status !== 'closed'}
                  onAlarm={() => setAlarming(r.assignment)}
                  onNotify={(kind) => setNotifying({ unit: r.assignment, kind })}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <FormError error={state.error} onClose={state.clearError} />
      {alarming !== null && (
        <ConfirmDialog
          title="Send alarm"
          message={
            <>
              Alarm {missionUnitLabel(alarming)} to “{mission.occurred_event}” again? The unit gets
              the mission&rsquo;s alarm: its type, address and position.
            </>
          }
          confirmLabel="Send Alarm"
          onCancel={() => setAlarming(null)}
          onConfirm={async () => {
            await missionUnitsApi.alarm(alarming.id);
            setAlarming(null);
          }}
        />
      )}
      {notifying !== null && (
        <NoticeDialog
          kind={notifying.kind}
          unit={notifying.unit}
          event={mission.occurred_event}
          onClose={() => setNotifying(null)}
        />
      )}
    </>
  );
}

type RowProps = {
  row: MissionUnitRow;
  missionId: string;
  canRelease: boolean;
  releasing: boolean;
  onRelease: () => void;
  canAlarm: boolean;
  onAlarm: () => void;
  onNotify: (kind: MissionNotice['kind']) => void;
};

function Row({
  row: { assignment: a, unit },
  missionId,
  canRelease,
  releasing,
  onRelease,
  canAlarm,
  onAlarm,
  onNotify,
}: RowProps) {
  const active = a.released_at === null;
  const label = unit ? unit.call_sign || unit.name : missionUnitLabel(a);
  const name = unit ? unit.name : a.unit_name;
  const menu = useContextMenu();
  const { unitTypes } = useCatalogs();
  const substitutes = a.aao_substitutes ? unitTypes.byId.get(a.aao_substitutes)?.name : undefined;
  return (
    <tr
      className={active ? undefined : styles.released}
      // Focusable so the context-menu key and Shift+F10 open the menu too.
      tabIndex={0}
      onContextMenu={menu.onContextMenu}
    >
      <td>
        <span className={styles.unit}>
          {label ?? name}
          {a.aao_assigned && (
            <Chip label="AAO" title="Assigned from the AAO proposal" className={styles.aao} />
          )}
          {a.aao_substitutes && (
            <span className="muted">instead of {substitutes ?? 'a deleted unit type'}</span>
          )}
        </span>
      </td>
      <td>
        {active && unit?.status ? (
          <span className={styles.status} title={fmsStatusLabels[unit.status.code]}>
            <FmsBadge code={unit.status.code} />
          </span>
        ) : (
          <span className="muted">{active && !unit ? 'unknown' : ''}</span>
        )}
      </td>
      <td className={tableStyles.meta}>
        {formatTime(a.created_at)}
        {!active && a.released_at && (
          <>
            <br />
            {formatTime(a.released_at)}
          </>
        )}
        {/* Portaled to the body; it sits here only to stay valid table markup. */}
        <ContextMenu at={menu.at} onClose={menu.close} label="Unit">
          {/* Released units too: a report may still come in after release. */}
          <UnitLogEntryItem unit={{ id: a.unit_id, label: label ?? name }} missionId={missionId} />
          {active && canAlarm && (
            <>
              <MenuItem icon={<NotificationsIcon />} onClick={onAlarm}>
                Send Alarm…
              </MenuItem>
              <MenuItem icon={<EditNoteIcon />} onClick={() => onNotify('mission_update')}>
                Send Update…
              </MenuItem>
              <MenuItem icon={<BlockIcon />} onClick={() => onNotify('mission_abort')}>
                Send Abort…
              </MenuItem>
            </>
          )}
          {active && canRelease && (
            <MenuItem icon={<LinkOffIcon />} disabled={releasing} onClick={onRelease}>
              Release
            </MenuItem>
          )}
        </ContextMenu>
      </td>
    </tr>
  );
}

export default MissionUnits;
