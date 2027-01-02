import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import { useState } from 'react';
import {
  criticalCategoryOf,
  elapsedText,
  formatPatientName,
  inboundUnits,
  isInbound,
  isWalkIn,
  localDate,
  type Patient,
  type PatientCriticalCategory,
  patientAge,
  uhsArrival,
} from '@/api/patients';
import { medicalCategoryPath, useMedicalCategories } from '@/api/medicalCategories';
import { isTransportOpen, transportUnitNames, usePatientTransports } from '@/api/transports';
import { useNow } from '@/app/useNow';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import { MutedMUI } from '../shared/FormMUI';

const time = (ts: string) =>
  new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

// A bar at a row's left edge in the category's color, within the row's padding;
// none for not_set.
const categoryBar = (category: PatientCriticalCategory) =>
  category === 'not_set'
    ? undefined
    : {
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: 6,
          bgcolor: `var(--triage-${category})`,
        },
      };

// The patients of an UHS as a list, each with a bar in its category's color:
// name (or Unknown), the time since it arrived (top right) with a symbol below
// while inbound or a transport is requested, age, medical category, when it
// arrived (or, inbound, was assigned), and Walk-in or its missions by name.
// With onArrive (the Inbound view) each row has an Arrived button.
function UhsPatientsMUI({
  patients,
  onOpen,
  onArrive,
  arriveDisabled = false,
}: {
  patients: readonly Patient[];
  onOpen: (p: Patient) => void;
  onArrive?: (p: Patient) => Promise<void>;
  arriveDisabled?: boolean;
}) {
  const now = useNow(60_000);
  const today = localDate(new Date(now));
  const categories = useMedicalCategories().data;
  // The patients whose arrival is being saved, so a double tap sends one.
  const [arriving, setArriving] = useState<ReadonlySet<string>>(new Set());
  if (patients.length === 0) return <MutedMUI>No patients.</MutedMUI>;

  const arrive = (p: Patient) => {
    if (!onArrive) return;
    setArriving((s) => new Set(s).add(p.id));
    void onArrive(p).finally(() =>
      setArriving((s) => {
        const next = new Set(s);
        next.delete(p.id);
        return next;
      }),
    );
  };

  return (
    <List disablePadding>
      {patients.map((p) => {
        const age = patientAge(p.birth_date, today);
        const missions = (p.other_missions ?? []).map((m) => m.name).join(', ');
        const arrival = uhsArrival(p);
        const secondary = [
          age === null ? null : `${age} years`,
          medicalCategoryPath(categories ?? [], p.medical_category),
          arrival ? `arrived ${time(arrival)}` : p.uhs ? `assigned ${time(p.uhs.since)}` : null,
          isWalkIn(p) ? 'Walk-in' : missions || null,
          p.event,
        ]
          .filter(Boolean)
          .join(' · ');
        const category = criticalCategoryOf(p);
        const text = (
          <>
            <ListItemText
              primary={formatPatientName(p)}
              secondary={secondary || undefined}
              slotProps={{
                primary: {
                  color: p.first_name || p.last_name ? undefined : 'text.secondary',
                  sx: { overflowWrap: 'anywhere' },
                },
              }}
            />
            <PatientStatus patient={p} now={now} />
          </>
        );
        if (!onArrive) {
          return (
            <ListItemButton key={p.id} divider onClick={() => onOpen(p)} sx={categoryBar(category)}>
              {text}
            </ListItemButton>
          );
        }
        return (
          <ListItem
            key={p.id}
            divider
            disablePadding
            // Room for the button; set here, as ListItem's own rule for a
            // secondary action overrides the padding set on the ListItemButton.
            sx={{ ...categoryBar(category), '& > .MuiListItemButton-root': { pr: 14 } }}
            secondaryAction={
              <Button
                variant="contained"
                size="small"
                disabled={arriveDisabled || arriving.has(p.id)}
                onClick={() => arrive(p)}
              >
                Arrived
              </Button>
            }
          >
            <ListItemButton onClick={() => onOpen(p)}>{text}</ListItemButton>
          </ListItem>
        );
      })}
    </List>
  );
}

// The row's right end: the time since the patient arrived, and below it whether
// it is inbound (with the unit that brings it) or its transport is requested.
// Its one-line texts take their room from the patient's text, up to a share
// that keeps that readable.
function PatientStatus({ patient: p, now }: { patient: Patient; now: number }) {
  const arrival = uhsArrival(p);
  return (
    <Stack
      sx={{
        flex: 'none',
        maxWidth: '65%',
        alignSelf: 'flex-start',
        alignItems: 'flex-end',
        ml: 1,
        my: 0.75,
      }}
    >
      {arrival ? <SinceArrival text={elapsedText(arrival, now)} /> : null}
      {isInbound(p) ? (
        <UnitsSymbol units={inboundUnits(p)} icon="login" label="Inbound" />
      ) : (
        <TransportSymbol id={p.id} />
      )}
    </Stack>
  );
}

// A request per patient, as the patient list does not tell; shared with the
// patient's page through the cache. The units assigned to the transport are
// named beside the symbol. Without an answer there is no symbol.
function TransportSymbol({ id }: { id: string }) {
  const open = usePatientTransports(id).data?.find(isTransportOpen);
  if (!open) return null;
  return (
    <UnitsSymbol
      units={transportUnitNames(open).join(', ')}
      icon="ambulance"
      label="Transport requested"
    />
  );
}

// A status symbol with the units it is about beside it, on one line.
function UnitsSymbol({ units, icon, label }: { units: string; icon: string; label: string }) {
  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, maxWidth: '100%' }}
    >
      <Box
        component="span"
        sx={{
          minWidth: 0,
          typography: 'body2',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
        title={units}
      >
        {units}
      </Box>
      <StatusSymbol icon={icon} label={label} />
    </Box>
  );
}

function StatusSymbol({ icon, label }: { icon: string; label: string }) {
  return (
    <Box
      component="span"
      role="img"
      aria-label={label}
      title={label}
      sx={{
        display: 'inline-flex',
        color: 'primary.main',
        '& .material-symbols-outlined': { fontSize: 22 },
      }}
    >
      <SymbolIcon name={icon} />
    </Box>
  );
}

function SinceArrival({ text }: { text: string }) {
  return (
    <Box
      component="span"
      role="img"
      aria-label={`Arrived ${text} ago`}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        typography: 'body2',
        color: 'text.secondary',
        fontVariantNumeric: 'tabular-nums',
        '& .material-symbols-outlined': { fontSize: 18 },
      }}
    >
      {text}
      <SymbolIcon name="schedule" />
    </Box>
  );
}

export default UhsPatientsMUI;
