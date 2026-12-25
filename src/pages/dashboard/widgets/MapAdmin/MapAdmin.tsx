import { useId, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import {
  mapSettingsApi,
  type MapSettingsInput,
  mapSettingsPath,
  mapStylesApi,
  resolveMapStyle,
  useMapSettings,
  useMapStyles,
} from '@/api/maps';
import { useResourceCache } from '@/api/resource';
import { FieldRow, FormError, Section, SectionText } from '@/components/form';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { OverlayListForm } from '../shared/OverlayListForm';

// What every map starts with: the basemap (the default map style, also set in
// Map Styles) and the overlays switched on. A map whose options pick a style
// keeps it; overlays a map or /m's Settings switched themselves stay as they
// are. Also the overlays every client is asked to download for offline use
// (api/proposedDownloads.ts).
function MapAdminWidget() {
  return (
    <div>
      <SectionText>
        <span className="muted">
          What every map starts with. A Map widget whose options pick a style keeps it, and overlays
          a user switched on or off stay so.
        </span>
      </SectionText>
      <DefaultStyle />
      <OverlayList field="default_overlays" legend="Overlays on by default" wmtsLayers />
      <OverlayList
        field="proposed_downloads"
        legend="Overlays proposed for download"
        hint="After signing in and choosing a user function, every browser that lacks the current version of one of these is asked to download it for offline use."
      />
    </div>
  );
}

// Saved on change, as in Map Styles' default column.
function DefaultStyle() {
  const styles = useMapStyles();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const rows = styles.items.toSorted((a, b) => a.name.localeCompare(b.name));
  // Without a style marked default, maps show the first one.
  const current = resolveMapStyle(styles.items, '');

  const choose = async (styleId: string) => {
    setBusy(true);
    try {
      await mapStylesApi.patch(styleId, { is_default: true });
      setError(null);
      await styles.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section legend="Basemap">
      {styles.loading && rows.length === 0 ? (
        <Spinner compact />
      ) : (
        <FieldRow id={`${id}-style`} label="Default style">
          <select
            id={`${id}-style`}
            className="grow"
            value={current?.id ?? ''}
            disabled={readOnly || busy || rows.length === 0}
            onChange={(e) => void choose(e.target.value)}
          >
            {rows.length === 0 && <option value="">No map styles</option>}
            {rows.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </FieldRow>
      )}
      {current && (
        <SectionText>
          <span className="muted">{current.url}</span>
        </SectionText>
      )}
      <div className="row">
        <button type="button" className="btn" onClick={() => openWidget('MapStyles')}>
          Manage styles
        </button>
      </div>
      <FormError error={error ?? styles.error} onClose={() => setError(null)} />
    </Section>
  );
}

type OverlayListProps = {
  field: keyof MapSettingsInput;
  legend: string;
  hint?: string;
  wmtsLayers?: boolean;
};

// One list of the map settings, saved on its own with a patch naming only it.
function OverlayList({ field, legend, hint, wmtsLayers }: OverlayListProps) {
  const { settings, error } = useMapSettings();
  const cache = useResourceCache();
  return (
    <OverlayListForm
      legend={legend}
      hint={hint}
      wmtsLayers={wmtsLayers}
      stored={settings ? (settings[field] ?? []) : undefined}
      loadError={error}
      save={async (ids) => cache.put(mapSettingsPath, await mapSettingsApi.patch({ [field]: ids }))}
      updatedAt={settings?.updated_at}
      updatedBy={settings?.updated_by}
      history={{ entityType: 'map_settings', entityId: '' }}
    />
  );
}

export default MapAdminWidget;
