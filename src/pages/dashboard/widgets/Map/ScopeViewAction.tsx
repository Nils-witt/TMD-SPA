import type { Map as MapLibreMap } from 'maplibre-gl';
import { useState } from 'react';
import { noChangesMessage, useReadOnly } from '@/api/connectivity';
import {
  type MapView,
  scopeMapSettingsApi,
  scopeMapSettingsPath,
  useScopeMapSettings,
} from '@/api/maps';
import { useResourceCache } from '@/api/resource';
import { useCan } from '@/app/session';
import ConfirmDialog from '@/components/ConfirmDialog';
import { SectionText } from '@/components/form';
import { selectedScopeName, useSelectedScope } from '@/data/selectedScope';
import { WidgetAction } from '../shared/WidgetActionBar';

// Finer than a pixel at the highest zoom; the rest is noise in the form.
const round = (n: number, digits: number) => Number(n.toFixed(digits));

function currentView(m: MapLibreMap): MapView {
  // Past the antimeridian the map repeats; the API wants -180..180.
  const { lng, lat } = m.getCenter().wrap();
  return { latitude: round(lat, 6), longitude: round(lng, 6), zoom: round(m.getZoom(), 2) };
}

// Saves where the map is as the session scope's start view (what Scope Map
// Defaults' Start view sets). Only offered where that widget could save it:
// with maps.scope_overlays, in a mission scope, and with an API that has the
// view (view_source).
function ScopeViewAction({ map }: { map: MapLibreMap | null }) {
  const selected = useSelectedScope();
  const { allowed } = useCan('maps.scope_overlays');
  const { settings } = useScopeMapSettings();
  const readOnly = useReadOnly();
  const cache = useResourceCache();
  // Taken when the dialog opens, so it saves what it shows.
  const [pending, setPending] = useState<MapView | null>(null);

  if (!allowed || selected.scopeId === null || !settings?.view_source) return null;
  const name = selectedScopeName(selected);

  return (
    <>
      <WidgetAction
        disabled={readOnly || !map}
        title={readOnly ? noChangesMessage() : `Start the maps of ${name} at this view`}
        onClick={() => map && setPending(currentView(map))}
      >
        Set as Scope Start View
      </WidgetAction>
      {pending && (
        <ConfirmDialog
          title="Scope start view"
          message={
            <>
              <SectionText>
                Start the maps of {name}, and of its sub scopes without their own, at latitude{' '}
                {pending.latitude}, longitude {pending.longitude}, zoom {pending.zoom}?
              </SectionText>
              <SectionText>
                <span className="muted">
                  Map widgets whose layout sets a start view, and maps a user moved on the
                  responsive view, keep theirs.
                </span>
              </SectionText>
            </>
          }
          confirmLabel="Set start view"
          onConfirm={async () => {
            cache.put(
              scopeMapSettingsPath,
              await scopeMapSettingsApi.patch({ default_view: pending }),
            );
            setPending(null);
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  );
}

export default ScopeViewAction;
