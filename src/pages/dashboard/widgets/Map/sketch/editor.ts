import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import {
  type GeoJSONStoreFeatures,
  type HexColor,
  TerraDraw,
  TerraDrawCircleMode,
  TerraDrawFreehandMode,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawRectangleMode,
  TerraDrawSelectMode,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import {
  type SketchGeometry,
  type SketchKind,
  fillOpacityOf,
  isSketchArea,
  uuidv7,
} from '@/api/sketches';
import { centerOf, distance } from './geometry';
import type { ShapeRow } from './model';

// The tools of the sidebar: Terra Draw's mode names, a sign being a point
// mode of its own name.

export const sketchTools = [
  'select',
  'point',
  'linestring',
  'polygon',
  'rectangle',
  'circle',
  'freehand',
  'sign',
] as const;
export type SketchTool = (typeof sketchTools)[number];

// Terra Draw would draw a selected sign's point over its image.
const visibleUnlessSign = (f: { properties: Record<string, unknown> }) =>
  f.properties.mode === 'sign' ? 0 : 1;

const kindOfMode: Record<string, SketchKind> = {
  point: 'point',
  linestring: 'line',
  polygon: 'polygon',
  rectangle: 'rectangle',
  circle: 'circle',
  freehand: 'freehand',
  sign: 'sign',
};
const modeOfKind: Record<SketchKind, string> = {
  point: 'point',
  line: 'linestring',
  polygon: 'polygon',
  rectangle: 'rectangle',
  circle: 'circle',
  freehand: 'freehand',
  sign: 'sign',
};

// A circle's radius: from its center to the ring. Terra Draw's own figure is
// not kept up to date by every edit of the select mode.
export function circleRadius(g: SketchGeometry): number | null {
  if (g.type !== 'Polygon') return null;
  const first = g.coordinates[0]?.[0];
  return first ? Math.round(distance(centerOf(g), first) * 10) / 10 : null;
}

// A drawn or edited shape, as the store keeps it.
export type DrawnShape = {
  id: string;
  kind: SketchKind;
  geometry: SketchGeometry;
  radius: number | null;
};

type Options = {
  map: MapLibreMap | null;
  // Bumped by each style load, which drops Terra Draw's layers.
  styleLoads: number;
  active: boolean;
  // The shapes the editor shows, i.e. those not hidden.
  shapes: readonly ShapeRow[];
  tool: SketchTool;
  color: string;
  fill: boolean;
  // For shapes being drawn, which have no stored opacity yet.
  fillOpacity: number;
  selectedId: string | null;
  onDrawn: (shape: DrawnShape) => void;
  onEdited: (shape: DrawnShape) => void;
  onSelect: (id: string | null) => void;
};

export type SketchEditor = {
  // Removes a shape drawn but not stored, when its name dialog is cancelled.
  discard: (id: string) => void;
  // The shapes the editor draws itself, which the map's layers leave out.
  owned: ReadonlySet<string>;
};

const isHex = (v: unknown): v is HexColor => typeof v === 'string' && v.startsWith('#');
const toGeometry = (f: GeoJSONStoreFeatures) => f.geometry as SketchGeometry;

// What decides whether a stored shape must be put into Terra Draw again.
const stamp = (s: ShapeRow) => JSON.stringify([s.geometry, s.color, s.fill, fillOpacityOf(s)]);

const toFeature = (s: ShapeRow): GeoJSONStoreFeatures => ({
  type: 'Feature',
  id: s.id,
  geometry: s.geometry,
  properties: {
    mode: modeOfKind[s.kind],
    color: s.color,
    fill: s.fill,
    opacity: fillOpacityOf(s),
    ...(s.kind === 'circle' && s.radius ? { radiusKilometers: s.radius / 1000 } : {}),
  },
});

const noIds: ReadonlySet<string> = new Set();

// Terra Draw on the map while editing: draws new shapes in the chosen tool,
// and in the select tool moves, reshapes and resizes stored ones. What it
// finishes goes to onDrawn and onEdited; the stored shapes come back in
// through shapes, so a change by someone else shows while editing.
export function useSketchEditor(o: Options): SketchEditor {
  const [draw, setDraw] = useState<TerraDraw | null>(null);
  const [owned, setOwned] = useState<ReadonlySet<string>>(noIds);
  // Read by Terra Draw's style functions, which a re-render does not reach.
  const current = useRef({
    color: o.color,
    fill: o.fill,
    fillOpacity: o.fillOpacity,
    selectedId: o.selectedId,
  });
  useLayoutEffect(() => {
    current.current = {
      color: o.color,
      fill: o.fill,
      fillOpacity: o.fillOpacity,
      selectedId: o.selectedId,
    };
  });
  // Each stored shape's stamp as last put into Terra Draw.
  const stamps = useRef(new Map<string, string>());
  // Drawn, waiting for their name.
  const drafts = useRef(new Set<string>());

  const onFinish = useEffectEvent((td: TerraDraw, id: string, mode: string, action: string) => {
    const f = td.getSnapshotFeature(id);
    if (!f) return;
    const kind = kindOfMode[String(f.properties.mode)];
    if (!kind) return;
    const geometry = toGeometry(f);
    const shape = { id, kind, geometry, radius: kind === 'circle' ? circleRadius(geometry) : null };
    if (action === 'draw' && mode !== 'select') {
      drafts.current.add(id);
      o.onDrawn(shape);
      return;
    }
    if (drafts.current.has(id)) return;
    stamps.current.delete(id);
    o.onEdited(shape);
  });
  const onSelect = useEffectEvent((id: string | null) => o.onSelect(id));

  const { map, styleLoads, active } = o;
  useEffect(() => {
    // Terra Draw adds its layers at start; the widget may reopen in Edit
    // before the first style has loaded.
    if (!map || !active || styleLoads === 0) return;
    const color = (f: GeoJSONStoreFeatures): HexColor =>
      isHex(f.properties.color) ? f.properties.color : (current.current.color as HexColor);
    const filled = (f: GeoJSONStoreFeatures) => {
      const { fill, opacity } = f.properties;
      if (!(typeof fill === 'boolean' ? fill : current.current.fill)) return 0;
      return typeof opacity === 'number' ? opacity : current.current.fillOpacity;
    };
    const polygonStyles = {
      fillColor: color,
      fillOpacity: filled,
      outlineColor: color,
      outlineWidth: 3,
    };
    const vertices = {
      draggable: true,
      midpoints: true,
      deletable: true,
    };
    const td = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map, prefixId: 'sketch-edit' }),
      idStrategy: {
        isValidId: (id) => typeof id === 'string' && id.length > 0,
        getId: () => uuidv7(Date.now()),
      },
      modes: [
        new TerraDrawSelectMode({
          // Delete is the sidebar's, so it is written as one change.
          keyEvents: { deselect: 'Escape', delete: null, rotate: null, scale: null },
          flags: {
            point: { feature: { draggable: true } },
            sign: { feature: { draggable: true } },
            linestring: { feature: { draggable: true, coordinates: vertices } },
            polygon: { feature: { draggable: true, coordinates: vertices } },
            freehand: { feature: { draggable: true, coordinates: vertices } },
            rectangle: {
              feature: { draggable: true, coordinates: { draggable: true, resizable: 'opposite' } },
            },
            circle: {
              feature: { draggable: true, coordinates: { draggable: true, resizable: 'center' } },
            },
          },
          styles: {
            selectedPolygonColor: color,
            selectedPolygonOutlineColor: color,
            selectedPolygonFillOpacity: filled,
            selectedPolygonOutlineWidth: 5,
            selectedLineStringColor: color,
            selectedLineStringWidth: 5,
            selectedPointColor: color,
            selectedPointWidth: 8,
            selectedPointOutlineColor: '#ffffff',
            selectedPointOutlineWidth: 2,
            selectedPointOpacity: visibleUnlessSign,
            selectedPointOutlineOpacity: visibleUnlessSign,
            selectionPointColor: '#ffffff',
            selectionPointOutlineColor: '#000000',
            selectionPointOutlineWidth: 1,
            selectionPointWidth: 5,
            midPointColor: '#ffffff',
            midPointOutlineColor: '#666666',
            midPointWidth: 3,
          },
        }),
        new TerraDrawPointMode({
          styles: {
            pointColor: color,
            pointWidth: 6,
            pointOutlineColor: '#ffffff',
            pointOutlineWidth: 2,
          },
        }),
        // The sign's image is the map layer's, which also marks it selected:
        // its point is only a handle, picked by distance, so it is not drawn.
        new TerraDrawPointMode({
          modeName: 'sign',
          styles: { pointOpacity: 0, pointOutlineOpacity: 0 },
        }),
        new TerraDrawLineStringMode({ styles: { lineStringColor: color, lineStringWidth: 3 } }),
        new TerraDrawPolygonMode({ styles: polygonStyles }),
        new TerraDrawRectangleMode({ styles: polygonStyles }),
        new TerraDrawCircleMode({ styles: polygonStyles }),
        new TerraDrawFreehandMode({ styles: polygonStyles }),
      ],
    });
    td.on('finish', (id, ctx) => onFinish(td, String(id), ctx.mode, ctx.action));
    td.on('select', (id) => onSelect(String(id)));
    td.on('deselect', () => onSelect(null));
    td.on('ready', () => setDraw(td));
    try {
      td.start();
    } catch {
      // A new style is still loading; its style.load starts the editor anew.
      return;
    }
    const drafted = drafts.current;
    const stamped = stamps.current;
    return () => {
      setDraw(null);
      setOwned(noIds);
      stamped.clear();
      drafted.clear();
      // A style change already removed its layers, which stop() would
      // remove again.
      try {
        td.stop();
      } catch {
        // Nothing left to remove.
      }
    };
  }, [map, styleLoads, active]);

  // The stored shapes into Terra Draw: new ones added, changed ones put
  // anew, deleted ones removed. Drafts stay until named or discarded.
  const { shapes, tool, selectedId } = o;
  useEffect(() => {
    if (!draw) return;
    const want = new Map(shapes.map((s) => [s.id, s]));
    const remove: string[] = [];
    for (const id of stamps.current.keys()) {
      if (!want.has(id)) {
        remove.push(id);
        stamps.current.delete(id);
      }
    }
    for (const id of drafts.current) {
      if (want.has(id)) drafts.current.delete(id);
    }
    const add: GeoJSONStoreFeatures[] = [];
    for (const s of shapes) {
      const st = stamp(s);
      if (stamps.current.get(s.id) === st) continue;
      stamps.current.set(s.id, st);
      if (draw.hasFeature(s.id)) {
        draw.updateFeatureGeometry(s.id, s.geometry);
        draw.updateFeatureProperties(s.id, {
          color: s.color,
          fill: isSketchArea(s.kind) && s.fill,
          opacity: fillOpacityOf(s),
        });
      } else {
        add.push(toFeature(s));
      }
    }
    const live = remove.filter((id) => draw.hasFeature(id));
    if (live.length > 0) draw.removeFeatures(live);
    if (add.length > 0) {
      for (const v of draw.addFeatures(add)) {
        // One Terra Draw refuses stays in the map's layers.
        if (!v.valid && v.id !== undefined) stamps.current.delete(String(v.id));
      }
    }
    const next = new Set(stamps.current.keys());
    setOwned((prev) =>
      prev.size === next.size && [...next].every((id) => prev.has(id)) ? prev : next,
    );
  }, [draw, shapes]);

  useEffect(() => {
    if (!draw) return;
    if (draw.getMode() !== tool) draw.setMode(tool);
  }, [draw, tool]);

  // A selection from the shape panel.
  useEffect(() => {
    if (!draw || tool !== 'select') return;
    const selected = draw.getSnapshot().find((f) => f.properties.selected === true);
    const was = selected ? String(selected.id) : null;
    if (was === selectedId) return;
    if (was) draw.deselectFeature(was);
    if (selectedId && draw.hasFeature(selectedId)) draw.selectFeature(selectedId);
  }, [draw, tool, selectedId]);

  return {
    discard: (id) => {
      drafts.current.delete(id);
      if (draw?.hasFeature(id)) draw.removeFeatures([id]);
    },
    owned,
  };
}
