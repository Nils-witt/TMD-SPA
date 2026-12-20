import type { MapView } from '@/api/maps';

// Where the Map page was last left in a scope, so it opens there again (also
// after a reload). Kept in this browser only, like the overlay settings. In
// another scope it opens at that scope's view (Scope Map Defaults).
const key = 'universam.mapView';

export type { MapView };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

// scope names the session's scope: its ID, or a mark for Default or Global.
export function readMapView(scope: string): MapView | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as
      (Partial<MapView> & { scope?: unknown }) | null;
    if (v && v.scope === scope && finite(v.latitude) && finite(v.longitude) && finite(v.zoom)) {
      return { latitude: v.latitude, longitude: v.longitude, zoom: v.zoom };
    }
  } catch {
    // Unreadable or no storage: the default view.
  }
  return null;
}

export function saveMapView(scope: string, view: MapView) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...view, scope }));
  } catch {
    // Without storage the map opens on the default view.
  }
}
