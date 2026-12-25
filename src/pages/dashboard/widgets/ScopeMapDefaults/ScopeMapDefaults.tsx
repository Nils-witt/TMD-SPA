import { type FormEvent, useId, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import {
  type MapView,
  type ScopeMapSettings,
  scopeMapSettingsApi,
  scopeMapSettingsPath,
  useScopeMapSettings,
} from '@/api/maps';
import { useResourceCache } from '@/api/resource';
import {
  FieldRow,
  FormActions,
  FormError,
  Section,
  SectionText,
  WidgetForm,
} from '@/components/form';
import { useCatalogs } from '@/data/catalogContext';
import { scopeName, selectedScopeName, useSelectedScope } from '@/data/selectedScope';
import { OverlayListForm } from '../shared/OverlayListForm';

// The overlays the maps of the session's scope start with, in place of Map
// Defaults' for it and its sub scopes without their own, and the view they
// start at. Each is inherited on its own. Setting them needs the functional
// maps.scope_overlays (the registry's permission); Default's are Map
// Defaults'.
function ScopeMapDefaultsWidget() {
  const selected = useSelectedScope();
  const { settings, error } = useScopeMapSettings();
  const { scopes } = useCatalogs();
  const cache = useResourceCache();

  if (selected.scopeId === null) {
    return (
      <SectionText>
        <span className="muted">
          The {selectedScopeName(selected)} scope's maps start with the overlays of Map Defaults.
          Choose a mission scope to set its own overlays and start view.
        </span>
      </SectionText>
    );
  }

  const name = selectedScopeName(selected);
  const own = settings?.default_overlays ?? null;
  const inherited =
    settings?.source === 'parent'
      ? `its parent scope ${scopeName(settings.source_scope_id, scopes.byId)}`
      : 'Map Defaults';
  const put = (value: ScopeMapSettings) => cache.put(scopeMapSettingsPath, value);

  return (
    <div>
      <SectionText>
        <span className="muted">
          {own === null
            ? `${name} has no overlays of its own: its maps start with those of ${inherited}. Saving gives it its own, also for its sub scopes without theirs.`
            : `${name} has its own overlays, also for its sub scopes without theirs. Inherit goes back to those of its parent scope or Map Defaults.`}{' '}
          Overlays a user switched on or off stay so.
        </span>
      </SectionText>
      <OverlayListForm
        legend="Overlays on by default"
        wmtsLayers
        stored={settings ? (own ?? settings.effective_default_overlays) : undefined}
        loadError={error}
        save={async (ids) => put(await scopeMapSettingsApi.patch({ default_overlays: ids }))}
        reset={
          own === null
            ? undefined
            : {
                label: 'Inherit',
                run: async () => put(await scopeMapSettingsApi.patch({ default_overlays: null })),
              }
        }
        updatedAt={settings?.updated_at}
        updatedBy={settings?.updated_by}
        history={{ entityType: 'scope_map_settings', entityId: '' }}
      />
      {/* An API before the start view sends no view_source. */}
      {settings?.view_source && (
        <StartViewForm
          // A saved or inherited change starts a fresh draft.
          key={JSON.stringify(settings.effective_default_view)}
          name={name}
          settings={settings}
          inheritedFrom={
            settings.view_source === 'parent'
              ? `its parent scope ${scopeName(settings.view_source_scope_id ?? null, scopes.byId)}`
              : null
          }
          onSaved={put}
        />
      )}
    </div>
  );
}

type ViewText = Record<keyof MapView, string>;

const bounds: Record<keyof MapView, { label: string; min: number; max: number; step: string }> = {
  latitude: { label: 'Latitude', min: -90, max: 90, step: 'any' },
  longitude: { label: 'Longitude', min: -180, max: 180, step: 'any' },
  zoom: { label: 'Zoom', min: 0, max: 22, step: 'any' },
};
const fields = Object.keys(bounds) as (keyof MapView)[];

const toText = (v: MapView | null | undefined): ViewText => ({
  latitude: v ? String(v.latitude) : '',
  longitude: v ? String(v.longitude) : '',
  zoom: v ? String(v.zoom) : '',
});

// The typed view, or null while a field is empty or out of range.
function parseView(t: ViewText): MapView | null {
  const out = {} as MapView;
  for (const f of fields) {
    const n = Number(t[f]);
    if (t[f].trim() === '' || !Number.isFinite(n) || n < bounds[f].min || n > bounds[f].max) {
      return null;
    }
    out[f] = n;
  }
  return out;
}

// The scope's start view: three numbers, saved together. A Map widget whose
// layout sets no start view of its own, and the responsive Map page without a
// view saved in the browser, start there.
function StartViewForm({
  name,
  settings,
  inheritedFrom,
  onSaved,
}: {
  name: string;
  settings: ScopeMapSettings;
  inheritedFrom: string | null;
  onSaved: (s: ScopeMapSettings) => void;
}) {
  const id = useId();
  const readOnly = useReadOnly();
  const own = settings.default_view ?? null;
  const stored = toText(settings.effective_default_view);
  const [draft, setDraft] = useState<ViewText>(stored);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = parseView(draft);
  const dirty = fields.some((f) => draft[f] !== stored[f]);

  const run = async (change: MapView | null) => {
    setBusy(true);
    try {
      onSaved(await scopeMapSettingsApi.patch({ default_view: change }));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !dirty || !view) return;
    void run(view);
  };

  let hint: string;
  if (own) {
    hint = `${name} has its own start view, also for its sub scopes without theirs. Inherit goes back to its parent scope's, if any.`;
  } else if (inheritedFrom) {
    hint = `${name} starts at the view of ${inheritedFrom}. Saving gives it its own.`;
  } else {
    hint = `${name} has no start view: each map starts at its own. Saving gives it one, also for its sub scopes without theirs.`;
  }

  return (
    <WidgetForm onSubmit={submit}>
      <Section legend="Start view" disabled={readOnly || busy}>
        <SectionText>
          <span className="muted">
            {hint} Map widgets whose layout sets a start view, and maps a user moved on the
            responsive view, keep theirs.
          </span>
        </SectionText>
        {fields.map((f) => (
          <FieldRow key={f} id={`${id}-${f}`} label={bounds[f].label}>
            <input
              id={`${id}-${f}`}
              type="number"
              inputMode="decimal"
              min={bounds[f].min}
              max={bounds[f].max}
              step={bounds[f].step}
              value={draft[f]}
              onChange={(e) => setDraft({ ...draft, [f]: e.target.value })}
            />
          </FieldRow>
        ))}
        {dirty && !view && (
          <SectionText>
            <span className="muted">
              Latitude −90 to 90, longitude −180 to 180 and zoom 0 to 22 are all needed.
            </span>
          </SectionText>
        )}
      </Section>
      <FormError error={error} onClose={() => setError(null)} />
      <FormActions
        submitLabel="Save"
        busy={busy}
        canSubmit={dirty && view !== null && !readOnly}
        dirty={dirty}
        onDiscard={() => setDraft(stored)}
        extra={
          own && (
            <button
              type="button"
              className="btn"
              disabled={busy || readOnly}
              onClick={() => void run(null)}
            >
              Inherit
            </button>
          )
        }
      />
    </WidgetForm>
  );
}

export default ScopeMapDefaultsWidget;
