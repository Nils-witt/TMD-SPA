import type { MapView } from '@/api/maps';
import type { ScreenMap, ScreenSelection } from '@/api/screens';
import type { OverlayState } from './overlayState';

// The map of a screen, moved by what an operator sends: the later of the view
// and the selected mission wins, and one sent again moves the map back after
// someone panned it.
export type RemoteView = {
  view: MapView | null;
  viewAt: string;
  flyToSelection: boolean;
  selectionAt: string;
};

const at = (sent: { sent_at: string } | null) => (sent ? Date.parse(sent.sent_at) : -Infinity);

// Where a screen's map is: at the sent view, unless a mission was sent after
// it, which the map then flies to. Sent together, the view was chosen on
// purpose.
export function remoteView(map: ScreenMap | null, selection: ScreenSelection | null): RemoteView {
  return {
    view: map && { latitude: map.latitude, longitude: map.longitude, zoom: map.zoom },
    viewAt: map?.sent_at ?? '',
    flyToSelection: selection !== null && at(selection) > at(map),
    selectionAt: selection?.sent_at ?? '',
  };
}

// The sent overlays still listed, by the tile server or as WMTS layers.
export function sentOverlayStates(
  map: ScreenMap | null,
  listed: readonly { id: string }[] | undefined,
): Record<string, OverlayState> {
  const known = new Set(listed?.map((o) => o.id));
  return Object.fromEntries(
    (map?.overlays ?? [])
      .filter((o) => known.has(o.id))
      .map((o) => [o.id, { on: true, opacity: o.opacity }]),
  );
}
