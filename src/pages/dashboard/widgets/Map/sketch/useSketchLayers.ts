import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect } from 'react';
import type { SignSpec } from '@/api/sketches';
import { ensureSignImages, ensureSketchLayers, setSketchData, sketchFeatures } from './layers';
import type { GroupRow, Hidden, ShapeRow } from './model';

// The sketch's own layers: what the editor does not draw itself.
export function useSketchLayers(
  map: MapLibreMap | null,
  styleLoads: number,
  shapes: readonly ShapeRow[],
  groups: readonly GroupRow[],
  hidden: Hidden,
  selectedId: string | null,
  omit: ReadonlySet<string>,
) {
  useEffect(() => {
    if (!map || styleLoads === 0) return;
    let stale = false;
    const signs = shapes.flatMap((s): SignSpec[] => (s.kind === 'sign' && s.sign ? [s.sign] : []));
    const data = sketchFeatures(shapes, groups, hidden, selectedId, omit);
    const apply = () => {
      if (stale) return;
      try {
        ensureSketchLayers(map);
        setSketchData(map, data);
      } catch {
        // A new style is still loading; its style.load comes back here.
      }
    };
    // Shapes show at once; signs once their images are there.
    apply();
    void ensureSignImages(map, signs).then(apply);
    return () => {
      stale = true;
    };
  }, [map, styleLoads, shapes, groups, hidden, selectedId, omit]);

  // Gone with the map otherwise; an empty sketch when the overlay unmounts.
  useEffect(
    () => () => {
      try {
        if (map?.getSource('sketch')) {
          setSketchData(map, { type: 'FeatureCollection', features: [] });
        }
      } catch {
        // The map is gone already.
      }
    },
    [map],
  );
}
