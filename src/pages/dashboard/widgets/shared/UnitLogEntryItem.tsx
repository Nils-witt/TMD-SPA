import { useCallback } from 'react';
import { useActiveMissionUnits } from '@/api/missionUnits';
import { EditNoteIcon } from '@/components/icons';
import MenuItem from '@/components/menu/MenuItem';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { useDashboard } from '@/pages/dashboard/dashboardContext';

type LogEntryUnit = {
  // The units server's ID; absent for a unit it no longer knows.
  id?: string;
  // What goes into the sender field: the call sign, else the name.
  label: string;
};

// Opens a LogbookForm window with the unit as sender, for the mission given
// (the widget's own, e.g. Units in Mission's), else the one the unit is on,
// else the selected one; that mission is selected first, as the form writes to
// the selected mission. Returns null when there is no mission to log to.
function useUnitLogEntry() {
  const { selectedId, update } = useDashboard();
  const { openWidget } = useWidgetWindows();
  const assignments = useActiveMissionUnits().byUnit;
  return useCallback(
    (unit: LogEntryUnit, missionId?: string | null) => {
      const target =
        missionId ?? (unit.id ? assignments.get(unit.id)?.mission : undefined) ?? selectedId;
      if (!target) return null;
      return () => {
        if (target !== selectedId) update({ selectedId: target });
        openWidget('LogbookForm', { sender: unit.label });
      };
    },
    [assignments, selectedId, update, openWidget],
  );
}

// The context-menu item of a unit's row (or marker).
function UnitLogEntryItem({ unit, missionId }: { unit: LogEntryUnit; missionId?: string | null }) {
  const open = useUnitLogEntry()(unit, missionId);
  return (
    <MenuItem
      icon={<EditNoteIcon />}
      disabled={open === null}
      title={open === null ? 'The unit is on no mission and none is selected' : undefined}
      onClick={() => open?.()}
    >
      Log Entry…
    </MenuItem>
  );
}

export default UnitLogEntryItem;
