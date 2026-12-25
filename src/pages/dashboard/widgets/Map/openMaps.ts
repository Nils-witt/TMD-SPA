import type { Map as MapLibreMap } from 'maplibre-gl';
import { useSyncExternalStore } from 'react';
import type { MapView } from '@/api/maps';
import { maxSentOverlays, type ScreenOverlay } from '@/api/screens';
import type { OverlayState } from './overlayState';

// The Map widgets open in this window, so an operator can send what one of
// them shows to a screen from outside the widget.

export type OpenMapView = MapView & { overlays: ScreenOverlay[] };

export type OpenMap = {
  id: number;
  placement: 'dashboard' | 'window';
  // What the map shows now.
  read: () => OpenMapView;
};

let maps: readonly OpenMap[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: readonly OpenMap[]) {
  maps = next;
  listeners.forEach((l) => l());
}

// Returns what removes it again.
export function addOpenMap(m: Omit<OpenMap, 'id'>): () => void {
  const id = nextId++;
  set([...maps, { ...m, id }]);
  return () => set(maps.filter((o) => o.id !== id));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const openMaps = () => maps;
export const useOpenMaps = () => useSyncExternalStore(subscribe, openMaps);

// Finer than a pixel at the highest zoom; the rest is noise.
const round = (n: number, digits: number) => Number(n.toFixed(digits));

export function currentView(m: MapLibreMap): MapView {
  // Past the antimeridian the map repeats; the API wants -180..180.
  const { lng, lat } = m.getCenter().wrap();
  return { latitude: round(lat, 6), longitude: round(lng, 6), zoom: round(m.getZoom(), 2) };
}

// The overlays switched on, of those listed (the tile server's and the WMTS
// layers): a stored state may name one that is gone.
export const visibleOverlays = (
  state: Readonly<Record<string, OverlayState>>,
  listed: readonly { id: string }[] | undefined,
): ScreenOverlay[] =>
  (listed ?? [])
    .flatMap((o) => {
      const s = state[o.id];
      return s?.on ? [{ id: o.id, opacity: round(s.opacity, 2) }] : [];
    })
    .slice(0, maxSentOverlays);
