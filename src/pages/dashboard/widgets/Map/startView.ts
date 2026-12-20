import type { MapView } from '@/api/maps';

// The Map widget's declared start view (registry.ts). withOption never stores
// a default, so a layout that shows this view has not chosen one of its own.
export const defaultStartView: Readonly<MapView> = { latitude: 51.16, longitude: 10.45, zoom: 5 };

// The view a map starts at: the layout's own, else the session scope's, else
// the declared default.
export function startView(own: MapView, scoped: MapView | null): MapView {
  const isDefault =
    own.latitude === defaultStartView.latitude &&
    own.longitude === defaultStartView.longitude &&
    own.zoom === defaultStartView.zoom;
  return isDefault && scoped ? scoped : own;
}
