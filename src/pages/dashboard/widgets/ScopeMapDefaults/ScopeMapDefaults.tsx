import { scopeMapSettingsApi, scopeMapSettingsPath, useScopeMapSettings } from '@/api/maps';
import { useResourceCache } from '@/api/resource';
import { SectionText } from '@/components/form';
import { useCatalogs } from '@/data/catalogContext';
import { scopeName, selectedScopeName, useSelectedScope } from '@/data/selectedScope';
import { OverlayListForm } from '../shared/OverlayListForm';

// The overlays the maps of the session's scope start with, in place of Map
// Defaults' for it and its sub scopes without their own. Setting them needs
// the functional maps.scope_overlays (the registry's permission); Default's
// are Map Defaults'.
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
          Choose a mission scope to set its own.
        </span>
      </SectionText>
    );
  }

  const own = settings?.default_overlays ?? null;
  const inherited =
    settings?.source === 'parent'
      ? `its parent scope ${scopeName(settings.source_scope_id, scopes.byId)}`
      : 'Map Defaults';
  const put = (value: typeof settings) => {
    if (value) cache.put(scopeMapSettingsPath, value);
  };

  return (
    <div>
      <SectionText>
        <span className="muted">
          {own === null
            ? `${selectedScopeName(selected)} has no overlays of its own: its maps start with those of ${inherited}. Saving gives it its own, also for its sub scopes without theirs.`
            : `${selectedScopeName(selected)} has its own overlays, also for its sub scopes without theirs. Inherit goes back to those of its parent scope or Map Defaults.`}{' '}
          Overlays a user switched on or off stay so.
        </span>
      </SectionText>
      <OverlayListForm
        legend="Overlays on by default"
        stored={settings ? (own ?? settings.effective_default_overlays) : undefined}
        loadError={error}
        save={async (ids) => put(await scopeMapSettingsApi.replace(ids))}
        reset={
          own === null
            ? undefined
            : { label: 'Inherit', run: async () => put(await scopeMapSettingsApi.clear()) }
        }
        updatedAt={settings?.updated_at}
        updatedBy={settings?.updated_by}
        history={{ entityType: 'scope_map_settings', entityId: '' }}
      />
    </div>
  );
}

export default ScopeMapDefaultsWidget;
