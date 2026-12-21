import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Fragment } from 'react';
import { type ProposedUnit, unitTypeName } from '@/api/aao';
import { fmsStatusLabels, type FmsTone, fmsTone } from '@/api/units';
import { useHasPermission } from '@/app/session';
import { useCatalogs } from '@/data/catalogContext';
import { useSelectedMission } from '@/data/selectedMissionContext';
import { accuracyThreshold } from '@/pages/dashboard/widgets/shared/accuracy';
import { formatDistance } from '@/pages/dashboard/widgets/shared/distance';
import type { WidgetProps } from '@/pages/dashboard/widgets/widgetOptions';
import {
  distanceAccuracyHint,
  distanceUnknown,
  outcomeText,
  type ProposalItemView,
  proposalHints,
  unitText,
  useProposedUnits,
  stillNeeded,
} from '@/pages/dashboard/widgets/ProposedUnits/proposedUnits';
import { ActionMUI, ActionsMUI } from '../shared/ActionsMUI';
import { FormErrorMUI, MutedMUI } from '../shared/FormMUI';

const toneColor: Record<FmsTone, 'success' | 'warning' | 'error' | 'info'> = {
  available: 'success',
  request: 'warning',
  unavailable: 'error',
  busy: 'info',
};

// The Proposed Units widget in MUI, on the same useProposedUnits.
function ProposedUnitsMUI({ options }: WidgetProps) {
  const state = useProposedUnits(useSelectedMission());
  const thresholdM = accuracyThreshold(options);
  const { mission, status, items, assigning, results } = state;
  const editor = useHasPermission('missions.edit');
  const { unitTypes } = useCatalogs();
  const busy = assigning.size > 0;

  if (mission === null) return <MutedMUI>No mission selected.</MutedMUI>;
  if (state.offline) {
    return <MutedMUI>The proposal needs the live units and is not available offline.</MutedMUI>;
  }

  return (
    <Stack sx={{ gap: 1.5 }}>
      <ActionsMUI label="Proposal actions">
        {editor && (
          <ActionMUI
            disabled={!state.canAssign || busy || state.proposed.length === 0}
            onClick={() => void state.assignAll()}
          >
            Assign all proposed
          </ActionMUI>
        )}
        <ActionMUI onClick={() => void state.reload()}>Refresh</ActionMUI>
      </ActionsMUI>
      {editor && state.canAlarm && (
        <FormControlLabel
          control={
            <Checkbox checked={state.alarm} onChange={(e) => state.setAlarm(e.target.checked)} />
          }
          label="Alarm units"
        />
      )}
      {results && (
        <Box role="status">
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {results.list.map((r) => (
              <Typography
                component="li"
                variant="body2"
                key={r.unitId}
                color={r.outcome === 'failed' ? 'error' : undefined}
              >
                <strong>{r.label}</strong>: {outcomeText(r, results.alarmed)}
              </Typography>
            ))}
          </Box>
          <Button size="small" onClick={state.clearResults}>
            Dismiss
          </Button>
        </Box>
      )}
      {state.loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <CircularProgress size={24} />
        </Box>
      ) : status !== undefined && status !== 'ok' ? (
        <MutedMUI>{proposalHints[status]}</MutedMUI>
      ) : (
        status === 'ok' &&
        (items.length === 0 ? (
          <MutedMUI>The mission’s AAO rule needs no units.</MutedMUI>
        ) : (
          items.map((it) => (
            <ItemMUI
              key={it.item_id}
              item={it}
              typeName={(id) => unitTypeName(unitTypes.byId, id)}
              editor={editor}
              thresholdM={thresholdM}
              canAssign={state.canAssign && !busy}
              assigning={assigning}
              onAssign={(u) => void state.assign([u])}
              onMore={() => state.loadMore(it)}
            />
          ))
        ))
      )}
      <FormErrorMUI error={state.error} onClose={state.clearError} />
    </Stack>
  );
}

function ItemMUI({
  item,
  typeName,
  editor,
  thresholdM,
  canAssign,
  assigning,
  onAssign,
  onMore,
}: {
  item: ProposalItemView;
  typeName: (id: string) => string;
  editor: boolean;
  thresholdM: number;
  canAssign: boolean;
  assigning: ReadonlySet<string>;
  onAssign: (u: ProposedUnit) => void;
  onMore: () => void;
}) {
  const proposedCount = item.proposed.length + item.substitutes.length;
  const rows = [...item.proposed, ...item.substitutes, ...item.extra];
  // missing is what not even the proposal fills.
  const needed = stillNeeded(item);
  return (
    <Stack component="section" aria-label={item.unit_type.name} sx={{ gap: 0.5 }}>
      <Typography sx={{ fontWeight: 500 }}>
        {item.unit_type.name}{' '}
        <Typography
          component="span"
          variant="body2"
          color={needed > 0 ? 'warning.main' : 'text.secondary'}
        >
          {item.assigned} / {item.required} assigned
          {needed > 0 && `, ${needed} missing`}
        </Typography>
      </Typography>
      <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {rows.map((u, i) => (
          <Fragment key={u.unit_id}>
            {i > 0 && <Divider component="li" aria-hidden />}
            <Stack
              component="li"
              direction="row"
              useFlexGap
              sx={{
                py: 1,
                gap: 1,
                alignItems: 'center',
                flexWrap: 'wrap',
                opacity: i >= proposedCount ? 0.7 : 1,
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ wordBreak: 'break-word' }}>{unitText(u)}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {u.distance_m === null
                    ? `Distance ${distanceUnknown}`
                    : formatDistance(u.distance_m)}
                  <AccuracyHintMUI u={u} thresholdM={thresholdM} />
                  {u.substitute_for && ` · instead of ${typeName(u.substitute_for)}`}
                </Typography>
              </Box>
              {u.status !== null && (
                <Chip
                  size="small"
                  label={u.status}
                  title={fmsStatusLabels[u.status]}
                  color={toneColor[fmsTone(u.status)]}
                />
              )}
              {editor && (
                <Button
                  size="small"
                  variant="outlined"
                  disabled={!canAssign}
                  onClick={() => onAssign(u)}
                >
                  {assigning.has(u.unit_id) ? 'Assigning…' : 'Assign'}
                </Button>
              )}
            </Stack>
          </Fragment>
        ))}
      </Stack>
      {item.missing > 0 && (
        <MutedMUI>
          No unit found for {item.missing} of the {needed} missing.
        </MutedMUI>
      )}
      {item.remaining > 0 && (
        <Box>
          <Button size="small" disabled={item.loadingMore} onClick={onMore}>
            {item.loadingMore ? 'Loading…' : `More (${item.remaining})`}
          </Button>
        </Box>
      )}
    </Stack>
  );
}

// After the distance, as on the desktop: the accuracy in the warning color
// when above the threshold; ±? when unknown.
function AccuracyHintMUI({ u, thresholdM }: { u: ProposedUnit; thresholdM: number }) {
  const hint = distanceAccuracyHint(u, thresholdM);
  if (hint === null) return null;
  return (
    <Typography
      component="span"
      variant="body2"
      role="img"
      aria-label={hint.text}
      title={hint.text}
      color={hint.state === 'inaccurate' ? 'warning.main' : 'text.secondary'}
      sx={{ ml: 0.75, fontWeight: hint.state === 'inaccurate' ? 500 : undefined }}
    >
      {hint.state === 'inaccurate' ? `⚠ ${hint.label}` : hint.label}
    </Typography>
  );
}

export default ProposedUnitsMUI;
