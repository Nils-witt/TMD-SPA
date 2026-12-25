import { installOverlayGrant, overlayGrant } from '@/api/overlayGrant';
import { screenSession } from './screenSession';

// The overlays follow the link. Set before anything shown hears of the new
// state, so no map asks the tile server in between.
function followLink() {
  const { self, clearing } = screenSession.state();
  const link = clearing ? null : self?.link;
  const map = link?.state.map;
  overlayGrant.set(link ? (map?.overlays.map((o) => o.id) ?? []) : null, map?.sent_at);
}

// Once, before the first render.
export function startScreen() {
  installOverlayGrant();
  screenSession.subscribe(followLink);
  void screenSession.start();
}
