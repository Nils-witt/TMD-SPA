import 'maplibre-gl/dist/maplibre-gl.css';
import {
  type GeoJSONSource,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type RequestTransformFunction,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { type ReactNode, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiTarget, authHeaders } from '@/api/client';
import type { Coordinates } from '@/api/missions';
import {
  fetchOverlayBounds,
  isTileServerUrl,
  mapStyleSpec,
  type Overlay,
  type OverlayBounds,
  overlayTileUrl,
  resolveMapStyle,
  useMapStyles,
  useDefaultOverlayStates,
  useOverlays,
  useScopeMapView,
} from '@/api/maps';
import { mapLibreTiles, padZoom } from '@/api/wmts';
import { useWmtsLayers, type WmtsLayer } from '@/api/wmtsLayers';
import Alert from '@/components/Alert';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, SectionText } from '@/components/form';
import { LocationIcon } from '@/components/icons';
import ContextMenu from '@/components/menu/ContextMenu';
import MenuItem from '@/components/menu/MenuItem';
import type { Point } from '@/components/menu/useContextMenu';
import type { ScreenLink } from '@/api/screens';
import { useSelectedMission } from '@/data/selectedMissionContext';
import { useDashboard } from '@/pages/dashboard/dashboardContext';
import { useScreenLink } from '@/screen/screenLink';
import type { WidgetProps } from '../widgetOptions';
import { type RemoteView, remoteView, sentOverlayStates } from './screenMap';
import { type MapMarker, type UnitMarker, useMapMarkers, useMapUnits } from './Map.ts';
import { formatPlace, useMapActions } from './mapActions';
import styles from './Map.module.scss';
import MapOptions from './MapOptions';
import { parseZoom } from './selectionZoom';
import { addOpenMap, currentView, type OpenMapView, visibleOverlays } from './openMaps';
import ScopeViewAction from './ScopeViewAction';
import { startView } from './startView';
import { defaultOverlayState, parseOverlayStates, type OverlayState } from './overlayState';
import { useWidgetState, WidgetInstanceContext } from '../widgetState';
import UnitLogEntryItem from '../shared/UnitLogEntryItem';
import { circlePolygon } from './sketch/geometry';
import { firstSketchLayer } from './sketch/layers';
import SketchOverlay from './sketch/SketchOverlay';

// MapLibre looks for its worker next to its own module, which Vite bundles
// away; point it at the worker file Vite serves as an asset instead.
setWorkerUrl(workerUrl);

// The least zoom the map flies to for the selected mission, unless the
// layout's selection-zoom option or the Options dialog sets another.
const defaultSelectionZoom = 15;

// As long as Android waits before its context menu.
const longPressMs = 500;

// The overlay tiles come from the tile server, which needs the user's token,
// or behind the mTLS proxy the client certificate (hence credentials). Nothing
// else gets them: the styles and basemap tiles are other origins.
const transformRequest: RequestTransformFunction = (url) => {
  if (!isTileServerUrl(url)) return { url: padZoom(url) };
  if (apiTarget() === 'mtls') return { url, credentials: 'include' };
  // MapLibre's default credentials (same-origin) send no cookies there.
  return { url, headers: authHeaders() };
};

// The markers are DOM elements built outside React, which need every class
// as a string; these are in Map.module.scss.
const markerStyles = styles as Readonly<
  Record<
    | 'marker'
    | 'selected'
    | 'unsaved'
    | 'pin'
    | 'dot'
    | 'unit'
    | 'unitStatus'
    | 'unitLabel'
    | 'withSymbol'
    | 'unitSymbol'
    | 'unitChip'
    | 'focused'
    | 'unitAccuracy',
    string
  >
>;

function markerElement(m: MapMarker, onClick: () => void): HTMLElement {
  // MapLibre positions the element by its transform, so the pin's shape is
  // drawn by an element inside it.
  const el = document.createElement('button');
  el.type = 'button';
  el.className = markerStyles.marker;
  el.dataset.status = m.status;
  el.title = m.unsaved ? `${m.title}\n(unsaved)` : m.title;
  el.setAttribute('aria-label', el.title);
  el.setAttribute('aria-pressed', String(m.selected));
  if (m.selected) el.classList.add(markerStyles.selected);
  if (m.unsaved) el.classList.add(markerStyles.unsaved);
  const pin = document.createElement('span');
  pin.className = markerStyles.pin;
  pin.setAttribute('aria-hidden', 'true');
  const dot = document.createElement('span');
  dot.className = markerStyles.dot;
  pin.append(dot);
  el.append(pin);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return el;
}

// A unit is its tactical symbol with its FMS status in a corner, or without a
// symbol a label with its status and short call sign; the short call sign is
// also shown below a symbol that does not name the unit. Centered on its
// position; a click focuses it (see MissionMap) and, for one on a mission,
// selects that mission. A unit shown where it was at a past time has no
// status, which is not known for then. A position less accurate than the
// threshold gets a warning badge, one of unknown accuracy a muted "?".
function unitElement(
  u: UnitMarker,
  focused: boolean,
  onClick: () => void,
  onContextMenu: ((at: Point) => void) | null,
): HTMLElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = markerStyles.unit;
  if (u.tone) el.dataset.tone = u.tone;
  el.dataset.accuracy = u.accuracyState;
  if (u.selected) el.classList.add(markerStyles.selected);
  if (focused) el.classList.add(markerStyles.focused);
  el.setAttribute('aria-pressed', String(focused));
  el.title = u.missionId ? u.title : `${u.title}\n(no mission)`;
  el.setAttribute('aria-label', el.title.replaceAll('\n', ', '));
  const status = document.createElement('span');
  status.className = markerStyles.unitStatus;
  status.textContent = u.status === null ? '–' : String(u.status);
  const label = document.createElement('span');
  label.className = markerStyles.unitLabel;
  label.textContent = u.label;
  if (u.symbol) {
    el.classList.add(markerStyles.withSymbol);
    const img = document.createElement('img');
    img.className = markerStyles.unitSymbol;
    img.src = u.symbol;
    img.alt = '';
    el.append(img);
    if (!u.past) el.append(status);
    if (!u.symbolNamed) el.append(label);
  } else {
    const chip = document.createElement('span');
    chip.className = markerStyles.unitChip;
    if (!u.past) chip.append(status);
    chip.append(label);
    el.append(chip);
  }
  if (u.accuracyState !== 'ok') {
    const badge = document.createElement('span');
    badge.className = markerStyles.unitAccuracy;
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = u.accuracyState === 'inaccurate' ? '!' : '?';
    el.append(badge);
  }
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  if (onContextMenu) {
    el.addEventListener('contextmenu', (e) => {
      // Kept from the map, whose own menu is about the position.
      e.preventDefault();
      e.stopPropagation();
      // The context-menu key gives no pointer position.
      if (e.clientX === 0 && e.clientY === 0) {
        const r = el.getBoundingClientRect();
        onContextMenu({ x: r.left + r.width / 2, y: r.bottom });
      } else {
        onContextMenu({ x: e.clientX, y: e.clientY });
      }
    });
  }
  return el;
}

// The area a focused unit may be in: a circle of its accuracy around its
// position, below the sketch and above the overlays.
const accuracySourceId = 'unit-accuracy';
const accuracyFillId = 'unit-accuracy-fill';
const accuracyLineId = 'unit-accuracy-line';
// MUI's warning orange; the map's paint cannot read the CSS variables.
const accuracyColor = '#ed6c02';

type AccuracyCircle = { longitude: number; latitude: number; radiusM: number };

function applyAccuracyCircle(m: MapLibreMap, circle: AccuracyCircle | null) {
  if (circle === null) {
    if (m.getLayer(accuracyLineId)) m.removeLayer(accuracyLineId);
    if (m.getLayer(accuracyFillId)) m.removeLayer(accuracyFillId);
    if (m.getSource(accuracySourceId)) m.removeSource(accuracySourceId);
    return;
  }
  const data: GeoJSON.Feature<GeoJSON.Polygon> = {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [circlePolygon([circle.longitude, circle.latitude], circle.radiusM)],
    },
  };
  const source = m.getSource<GeoJSONSource>(accuracySourceId);
  if (source) {
    source.setData(data);
    return;
  }
  m.addSource(accuracySourceId, { type: 'geojson', data });
  const before = firstSketchLayer(m);
  m.addLayer(
    {
      id: accuracyFillId,
      type: 'fill',
      source: accuracySourceId,
      paint: { 'fill-color': accuracyColor, 'fill-opacity': 0.15 },
    },
    before,
  );
  m.addLayer(
    {
      id: accuracyLineId,
      type: 'line',
      source: accuracySourceId,
      paint: { 'line-color': accuracyColor, 'line-width': 2, 'line-dasharray': [2, 2] },
    },
    before,
  );
}

// A dotted line from the focused unit to the selected mission, below the
// accuracy circle and the sketch, above the overlays.
const unitLinkId = 'unit-mission-link';
// MUI's error red, as the paint cannot read the CSS variables.
const unitLinkColor = '#d32f2f';

type UnitLink = { from: [number, number]; to: [number, number] };

function applyUnitLink(m: MapLibreMap, link: UnitLink | null) {
  if (link === null) {
    if (m.getLayer(unitLinkId)) m.removeLayer(unitLinkId);
    if (m.getSource(unitLinkId)) m.removeSource(unitLinkId);
    return;
  }
  const data: GeoJSON.Feature<GeoJSON.LineString> = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: [link.from, link.to] },
  };
  const source = m.getSource<GeoJSONSource>(unitLinkId);
  if (source) {
    source.setData(data);
    return;
  }
  m.addSource(unitLinkId, { type: 'geojson', data });
  m.addLayer(
    {
      id: unitLinkId,
      type: 'line',
      source: unitLinkId,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      // Round caps on near-empty dashes make dots.
      paint: { 'line-color': unitLinkColor, 'line-width': 3, 'line-dasharray': [0.1, 2] },
    },
    m.getLayer(accuracyFillId) ? accuracyFillId : firstSketchLayer(m),
  );
}

// Of the MapLibre source and layer.
const overlaySourceId = (id: string) => `overlay-${id}`;

// The bounds of the version they were read for, whose tiles the map shows.
type VersionBounds = OverlayBounds & { version: string };

// What MapLibre loads an overlay's tiles from.
type OverlaySource = {
  tiles: [string];
  tileSize: number;
  bounds: [number, number, number, number];
  minzoom: number;
  maxzoom: number;
};

// By overlay ID: the tile server's overlays whose bounds are known, and the
// WMTS layers.
function overlaySources(
  bounds: Readonly<Record<string, VersionBounds>>,
  wmtsLayers: readonly WmtsLayer[],
): ReadonlyMap<string, OverlaySource> {
  const sources = new Map<string, OverlaySource>();
  const add = (id: string, tiles: string, tileSize: number, b: OverlayBounds) =>
    sources.set(id, {
      tiles: [tiles],
      tileSize,
      bounds: [b.west, b.south, b.east, b.north],
      minzoom: b.min_zoom,
      maxzoom: b.max_zoom,
    });
  for (const [id, b] of Object.entries(bounds)) {
    const tiles = overlayTileUrl({ id, version: b.version });
    if (tiles !== null) add(id, tiles, 256, b);
  }
  for (const l of wmtsLayers) {
    add(l.id, mapLibreTiles(l.tile_url), l.tile_size, {
      ...l.bounds,
      min_zoom: l.min_zoom,
      max_zoom: l.max_zoom,
    });
  }
  return sources;
}

// Overlays are drawn above the style's layers, in the order turned on; the
// mission markers stay above them. Overlays without a source (yet, or any
// more) are not shown. applied remembers what was added, by overlay ID.
function applyOverlays(
  m: MapLibreMap,
  state: Readonly<Record<string, OverlayState>>,
  sources: ReadonlyMap<string, OverlaySource>,
  applied: Map<string, string>,
) {
  // One no longer in the state (a screen's next map view) is off.
  for (const id of new Set([...Object.keys(state), ...applied.keys()])) {
    const key = overlaySourceId(id);
    const s = state[id] ?? defaultOverlayState;
    const source = s.on ? sources.get(id) : undefined;
    // A new version, or a changed layer, has other tiles: its source is added
    // again.
    const wanted = source && JSON.stringify(source);
    if (wanted === undefined || applied.get(id) !== wanted) {
      if (m.getLayer(key)) m.removeLayer(key);
      if (m.getSource(key)) m.removeSource(key);
      applied.delete(id);
    }
    if (!source || wanted === undefined) continue;
    if (!m.getSource(key)) m.addSource(key, { type: 'raster', ...source });
    applied.set(id, wanted);
    if (!m.getLayer(key)) {
      // Below a unit's link and accuracy circle, if they are shown.
      const before = m.getLayer(unitLinkId)
        ? unitLinkId
        : m.getLayer(accuracyFillId)
          ? accuracyFillId
          : firstSketchLayer(m);
      m.addLayer({ id: key, type: 'raster', source: key }, before);
    }
    m.setPaintProperty(key, 'raster-opacity', s.opacity);
  }
}

export type OverlayControl = {
  state: Readonly<Record<string, OverlayState>>;
  onChange: (id: string, state: OverlayState) => void;
};

const parseStyleId = (v: unknown) => (typeof v === 'string' ? v : undefined);

const noOverlays: Record<string, OverlayState> = {};
const noOverlayList: readonly Overlay[] = [];
const noWmtsLayers: readonly WmtsLayer[] = [];

// The overlays admins switched on by default (Map Admin) start on, until the
// map's own state switches them. Without overlayControl the map keeps that
// state and shows a switcher; with it the caller keeps the state and offers
// the switch elsewhere (the responsive UI's Settings). show-<status> off leaves those missions out,
// except the selected one.
export function MissionMap({
  options,
  selectedId,
  onSelect: select,
  selectedUnitId,
  onSelectUnit,
  overlayControl,
  onViewChange,
  onContextMenu,
  onUnitContextMenu,
  notice,
  sketchEditable = true,
  remote,
  sendable = false,
}: WidgetProps & {
  selectedId: string | null;
  onSelect: (id: string) => void;
  // The focused unit, kept by the caller (the dashboard's selected unit);
  // without onSelectUnit the map keeps it itself. One focused elsewhere is
  // flown to.
  selectedUnitId?: string | null;
  onSelectUnit?: (id: string | null) => void;
  overlayControl?: OverlayControl;
  // Called after each pan or zoom (and fly to the selected mission).
  onViewChange?: (view: { latitude: number; longitude: number; zoom: number }) => void;
  // A right click or long press on the map, with the viewport point and the
  // position under it; without it the browser's own menu shows.
  onContextMenu?: (at: Point, position: Coordinates) => void;
  // A right click on a unit's marker; without it the browser's own menu shows.
  onUnitContextMenu?: (at: Point, unit: UnitMarker) => void;
  // Shown with the map's own alerts.
  notice?: ReactNode;
  // Without it the sketch offers View and Timeline only (/m).
  sketchEditable?: boolean;
  // On a screen: no controls, and only the overlays of overlayControl.
  remote?: RemoteView;
  // Offered to send to a screen (openMaps.ts).
  sendable?: boolean;
}) {
  const { markers, selected, error } = useMapMarkers(options, selectedId);
  // The time of the sketch timeline's past state, where the units are shown.
  const [pastAt, setPastAt] = useState<string | null>(null);
  // The unit clicked last, or selected in another widget, whose accuracy
  // circle is shown while its position is less accurate than the threshold.
  // Cleared by a click on the map, by Escape, or by clicking it again; a unit
  // no longer shown is not focused.
  const [ownFocusedUnitId, setOwnFocusedUnitId] = useState<string | null>(null);
  const focusedUnitId = onSelectUnit ? (selectedUnitId ?? null) : ownFocusedUnitId;
  const setFocusedUnitId = onSelectUnit ?? setOwnFocusedUnitId;
  // The map's handlers, added once, call the latest setter.
  const setFocusedRef = useRef(setFocusedUnitId);
  useEffect(() => {
    setFocusedRef.current = setFocusedUnitId;
  });
  const { units, error: unitsError } = useMapUnits(options, selectedId, pastAt, focusedUnitId);
  const focusedUnit = units.find((u) => u.id === focusedUnitId);
  // The unit focused by a click on the map, which is not flown to.
  const clickedUnitId = useRef<string | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const mapStyles = useMapStyles();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  // The same map as state, for the sketch overlay's hooks.
  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const { overlays, error: overlaysError } = useOverlays();
  const { items: wmtsLayers, error: wmtsError } = useWmtsLayers();
  // Kept per dashboard widget, so a reload keeps each map's overlays.
  const [ownOverlayState, setOwnOverlayState] = useWidgetState<Record<string, OverlayState>>(
    'overlays',
    noOverlays,
    parseOverlayStates,
  );
  // Starts from the layout's option; the Options dialog changes it per widget.
  const [selectionZoom, setSelectionZoom] = useWidgetState(
    'selectionZoom',
    parseZoom(Number(options['selection-zoom'])) ?? defaultSelectionZoom,
    parseZoom,
  );
  const selectionZoomRef = useRef(selectionZoom);
  useEffect(() => {
    selectionZoomRef.current = selectionZoom;
  });
  const isRemote = remote !== undefined;
  const defaultOverlays = useDefaultOverlayStates();
  const ownOrControlled = overlayControl?.state ?? ownOverlayState;
  const overlayState = useMemo(
    () => (isRemote ? ownOrControlled : { ...defaultOverlays, ...ownOrControlled }),
    [isRemote, defaultOverlays, ownOrControlled],
  );
  const setOverlay =
    overlayControl?.onChange ??
    ((id: string, st: OverlayState) => setOwnOverlayState((prev) => ({ ...prev, [id]: st })));
  // Lets the bounds' callbacks turn an overlay off with the latest setter and
  // state.
  const overlayRef = useRef({ overlayState, setOverlay });
  useEffect(() => {
    overlayRef.current = { overlayState, setOverlay };
  });
  const [overlayBounds, setOverlayBounds] = useState<Record<string, VersionBounds>>({});
  const [overlayError, setOverlayError] = useState<string | null>(null);
  const boundsLoading = useRef(new Set<string>());
  const sources = useMemo(
    () => overlaySources(overlayBounds, wmtsLayers),
    [overlayBounds, wmtsLayers],
  );
  const appliedOverlays = useRef(new Map<string, string>());
  // Setting a style drops the overlays' layers, so they are added again on each
  // load.
  const [styleLoads, setStyleLoads] = useState(0);
  // Chosen in the Options dialog; empty, or a style that is gone, leaves the
  // layout's.
  const [ownStyleId, setOwnStyleId] = useWidgetState('style', '', parseStyleId);
  const layoutStyle = resolveMapStyle(mapStyles.items, String(options.style));
  const ownStyle = isRemote ? undefined : mapStyles.items.find((s) => s.id === ownStyleId);
  // undefined until the styles are loaded.
  const styleUrl = (ownStyle ?? layoutStyle)?.url;
  // A scope view that loads after the map was created, or changes, moves it
  // there by the effect below.
  const scopeView = useScopeMapView();
  const { latitude, longitude, zoom } =
    remote?.view ??
    startView(
      {
        latitude: Number(options.latitude),
        longitude: Number(options.longitude),
        zoom: Number(options.zoom),
      },
      scopeView,
    );
  const viewAt = remote?.viewAt ?? '';
  // The view the map is created with; the effects below apply later changes.
  const initial = useRef({ latitude, longitude, zoom, viewAt });
  // Lets the markers' click handlers call the latest select.
  const selectRef = useRef(select);
  const viewChangeRef = useRef(onViewChange);
  const contextMenuRef = useRef(onContextMenu);
  const unitMenuRef = useRef(onUnitContextMenu);
  useEffect(() => {
    selectRef.current = select;
    viewChangeRef.current = onViewChange;
    contextMenuRef.current = onContextMenu;
    unitMenuRef.current = onUnitContextMenu;
  });
  // The markers are rebuilt when it comes or goes, not when it changes.
  const hasUnitMenu = onUnitContextMenu !== undefined;

  // Created once, sized to the widget as its frame is resized; the style is set
  // once the styles are loaded.
  useEffect(() => {
    if (!container.current) return;
    const i = initial.current;
    const m = new MapLibreMap({
      container: container.current,
      center: [i.longitude, i.latitude],
      zoom: i.zoom,
      attributionControl: false,
      transformRequest,
    });
    if (!isRemote) m.addControl(new NavigationControl(), 'top-right');
    m.on('style.load', () => setStyleLoads((n) => n + 1));
    // The unit markers stop their clicks, so this is a click beside them.
    m.on('click', () => setFocusedRef.current(null));
    m.on('moveend', () => {
      const { lng, lat } = m.getCenter();
      viewChangeRef.current?.({ latitude: lat, longitude: lng, zoom: m.getZoom() });
    });
    // Past the antimeridian the map repeats; the API wants -180..180.
    const openMenu = (x: number, y: number, at: { lng: number; lat: number }) =>
      contextMenuRef.current?.({ x, y }, { lat: at.lat, lon: at.lng });
    // iOS fires no contextmenu on a long press, Android does; whichever comes
    // first opens the menu, and the other is ignored.
    let pressTimer: ReturnType<typeof setTimeout> | undefined;
    let pressStart: { x: number; y: number } | null = null;
    let pressedAt = 0;
    const cancelPress = () => {
      clearTimeout(pressTimer);
      pressStart = null;
    };
    m.on('contextmenu', (e) => {
      if (!contextMenuRef.current) return;
      e.originalEvent.preventDefault();
      cancelPress();
      if (Date.now() - pressedAt < 1000) return;
      openMenu(e.originalEvent.clientX, e.originalEvent.clientY, e.lngLat.wrap());
    });
    m.on('touchstart', (e) => {
      cancelPress();
      const touches = e.originalEvent.touches;
      if (!contextMenuRef.current || touches.length !== 1) return;
      const { clientX: x, clientY: y } = touches[0]!;
      const lngLat = e.lngLat.wrap();
      pressStart = { x, y };
      pressTimer = setTimeout(() => {
        pressedAt = Date.now();
        pressStart = null;
        openMenu(x, y, lngLat);
      }, longPressMs);
    });
    // A drag or a second finger is a pan or pinch, not a press.
    m.on('touchmove', (e) => {
      const t = e.originalEvent.touches;
      const touch = t.length === 1 ? t[0] : undefined;
      if (
        pressStart &&
        (!touch || Math.hypot(touch.clientX - pressStart.x, touch.clientY - pressStart.y) > 10)
      ) {
        cancelPress();
      }
    });
    m.on('touchend', cancelPress);
    m.on('touchcancel', cancelPress);
    m.on('movestart', (e) => {
      // Only the user's own moves, not flying to the selected mission.
      if (e.originalEvent) cancelPress();
    });
    const resize = new ResizeObserver(() => m.resize());
    resize.observe(container.current);
    map.current = m;
    setMapInstance(m);
    return () => {
      clearTimeout(pressTimer);
      resize.disconnect();
      setMapInstance(null);
      m.remove();
      map.current = null;
    };
  }, [isRemote]);

  useEffect(() => {
    // Diffed against the style before, the overlays' and the sketch's layers
    // would go without a style.load to add them again.
    if (styleUrl) map.current?.setStyle(mapStyleSpec(styleUrl), { diff: false });
  }, [styleUrl]);

  useEffect(() => {
    const m = map.current;
    if (!m || styleLoads === 0) return;
    try {
      applyOverlays(m, overlayState, sources, appliedOverlays.current);
    } catch {
      // A new style is still loading; its style.load applies the overlays.
    }
  }, [overlayState, sources, styleLoads]);

  // Fetches an overlay's bounds once it is on, whether turned on here or
  // stored; an overlay whose bounds cannot be read is turned off again. Only
  // overlays the API lists, as a stored one may be gone. A new current
  // version is read again, as its bounds and tiles may differ.
  const listed = overlays?.enabled ? overlays.overlays : undefined;
  useEffect(() => {
    if (!listed) return;
    for (const overlay of listed) {
      const { id, version } = overlay;
      const loading = `${id}@${version}`;
      if (
        !overlayState[id]?.on ||
        overlayBounds[id]?.version === version ||
        boundsLoading.current.has(loading)
      )
        continue;
      boundsLoading.current.add(loading);
      fetchOverlayBounds(overlay)
        .then((b) => {
          setOverlayBounds((prev) => ({ ...prev, [id]: { ...b, version } }));
          setOverlayError(null);
        })
        .catch((err: Error) => {
          setOverlayError(err.message);
          const { overlayState: current, setOverlay: set } = overlayRef.current;
          set(id, { ...(current[id] ?? defaultOverlayState), on: false });
        })
        .finally(() => boundsLoading.current.delete(loading));
    }
  }, [listed, overlayState, overlayBounds]);

  useEffect(() => {
    const i = initial.current;
    if (
      latitude === i.latitude &&
      longitude === i.longitude &&
      zoom === i.zoom &&
      viewAt === i.viewAt
    ) {
      return;
    }
    Object.assign(i, { latitude, longitude, zoom, viewAt });
    map.current?.jumpTo({ center: [longitude, latitude], zoom });
  }, [latitude, longitude, zoom, viewAt]);

  // The selected marker on top.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const placed = markers
      .toSorted((a, b) => Number(a.selected) - Number(b.selected))
      .map((mk) =>
        new Marker({
          element: markerElement(mk, () => selectRef.current(mk.id)),
          anchor: 'bottom',
        })
          .setLngLat([mk.longitude, mk.latitude])
          .addTo(m),
      );
    return () => placed.forEach((p) => p.remove());
  }, [markers]);

  // The unit whose marker had keyboard focus when the markers were replaced,
  // so the new one gets it back.
  const refocusUnit = useRef<string | null>(null);

  // Below the mission pins (their z-index), the selected mission's on top.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const placed = units
      .toSorted((a, b) => Number(a.selected) - Number(b.selected))
      .map((u) => {
        const missionId = u.missionId;
        const onClick = () => {
          const next = u.id === focusedUnitId ? null : u.id;
          clickedUnitId.current = next;
          // The mission first: selecting another one clears the unit.
          if (missionId) selectRef.current(missionId);
          setFocusedRef.current(next);
        };
        const element = unitElement(
          u,
          u.id === focusedUnitId,
          onClick,
          hasUnitMenu ? (at) => unitMenuRef.current?.(at, u) : null,
        );
        const marker = new Marker({ element, anchor: 'center' })
          .setLngLat([u.longitude, u.latitude])
          .addTo(m);
        if (refocusUnit.current === u.id) element.focus({ preventScroll: true });
        return { id: u.id, marker };
      });
    refocusUnit.current = null;
    return () => {
      const active = document.activeElement;
      refocusUnit.current = placed.find((p) => p.marker.getElement() === active)?.id ?? null;
      placed.forEach((p) => p.marker.remove());
    };
  }, [units, focusedUnitId, hasUnitMenu]);

  // Escape within the map clears the focused unit.
  const hasFocusedUnit = focusedUnit !== undefined;
  useEffect(() => {
    const el = wrapper.current;
    if (!el || !hasFocusedUnit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusedRef.current(null);
    };
    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, [hasFocusedUnit]);

  // Read when it is sent, so moving the map renders nothing.
  const placement = use(WidgetInstanceContext) === null ? 'window' : 'dashboard';
  const sentOverlays = useRef<OpenMapView['overlays']>([]);
  useEffect(() => {
    sentOverlays.current = visibleOverlays(overlayState, [...(listed ?? []), ...wmtsLayers]);
  });
  useEffect(() => {
    if (!sendable || !mapInstance) return;
    return addOpenMap({
      placement,
      read: () => ({ ...currentView(mapInstance), overlays: sentOverlays.current }),
    });
  }, [sendable, mapInstance, placement]);

  // A string, so the effect runs only when the line itself changes; none
  // while the unit is at the mission's location.
  const linkKey =
    focusedUnit && selected
      ? `${focusedUnit.longitude},${focusedUnit.latitude},${selected.longitude},${selected.latitude}`
      : '';
  useEffect(() => {
    const m = map.current;
    if (!m || styleLoads === 0) return;
    const [ulng = 0, ulat = 0, mlng = 0, mlat = 0] = linkKey.split(',').map(Number);
    const same = ulng === mlng && ulat === mlat;
    try {
      applyUnitLink(m, linkKey === '' || same ? null : { from: [ulng, ulat], to: [mlng, mlat] });
    } catch {
      // A new style is still loading; its style.load draws the line again.
    }
  }, [linkKey, styleLoads]);

  // A string, so the effect runs only when the circle itself changes.
  const circleKey =
    focusedUnit?.accuracyState === 'inaccurate' && focusedUnit.accuracy !== null
      ? `${focusedUnit.longitude},${focusedUnit.latitude},${focusedUnit.accuracy}`
      : '';
  useEffect(() => {
    const m = map.current;
    if (!m || styleLoads === 0) return;
    const [longitude = 0, latitude = 0, radiusM = 0] = circleKey.split(',').map(Number);
    try {
      applyAccuracyCircle(m, circleKey === '' ? null : { longitude, latitude, radiusM });
    } catch {
      // A new style is still loading; its style.load draws the circle again.
    }
  }, [circleKey, styleLoads]);

  // Fly again when the selected mission, or where it is, changes; not when
  // only the selection zoom does.
  const flies = remote?.flyToSelection ?? true;
  const selectionAt = remote?.selectionAt ?? '';
  const target = selected && flies ? `${selected.longitude},${selected.latitude}` : '';
  useEffect(() => {
    const m = map.current;
    if (!m || target === '') return;
    const [lng = 0, lat = 0] = target.split(',').map(Number);
    m.flyTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), selectionZoomRef.current) });
  }, [target, selectionAt]);

  // Fly to a unit focused elsewhere once it is shown, after the mission;
  // once per focus, so its moves do not pull the map back.
  const flownUnitId = useRef<string | null>(null);
  const unitTarget = focusedUnit ? `${focusedUnit.longitude},${focusedUnit.latitude}` : '';
  useEffect(() => {
    const m = map.current;
    if (focusedUnitId === null) {
      flownUnitId.current = null;
      clickedUnitId.current = null;
    }
    if (!m || unitTarget === '' || focusedUnitId === null || !flies) return;
    const focus = `${focusedUnitId}@${selectionAt}`;
    if (flownUnitId.current === focus) return;
    flownUnitId.current = focus;
    const clicked = clickedUnitId.current === focusedUnitId;
    clickedUnitId.current = null;
    if (clicked) return;
    const [lng = 0, lat = 0] = unitTarget.split(',').map(Number);
    m.flyTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), selectionZoomRef.current) });
  }, [focusedUnitId, unitTarget, flies, selectionAt]);

  // Of the WMTS layers shown, each once.
  const attribution = [
    ...new Set(
      wmtsLayers.flatMap((l) => (overlayState[l.id]?.on && l.attribution ? [l.attribution] : [])),
    ),
  ].join(' · ');

  return (
    <div ref={wrapper} className={styles.wrapper}>
      {notice}
      {error && <Alert severity="error">{error}</Alert>}
      {unitsError && <Alert severity="warning">Units: {unitsError}</Alert>}
      {mapStyles.error && <Alert severity="error">Map styles: {mapStyles.error}</Alert>}
      {!mapStyles.loading && !mapStyles.error && mapStyles.items.length === 0 && (
        <Alert severity="warning">No map style is configured.</Alert>
      )}
      {overlaysError && <Alert severity="warning">Overlays: {overlaysError}</Alert>}
      {wmtsError && <Alert severity="warning">WMTS layers: {wmtsError}</Alert>}
      {overlayError && (
        <Alert severity="warning" onClose={() => setOverlayError(null)}>
          Overlay: {overlayError}
        </Alert>
      )}
      <div className={styles.mapFrame}>
        <div ref={container} className={styles.map} />
        {attribution && <div className={styles.attribution}>{attribution}</div>}
        <SketchOverlay
          map={mapInstance}
          styleLoads={styleLoads}
          editable={sketchEditable}
          onPastChange={setPastAt}
        />
        <MapOptions
          selectionZoom={selectionZoom}
          onSelectionZoomChange={setSelectionZoom}
          mapStyles={mapStyles.items}
          layoutStyle={layoutStyle}
          styleId={ownStyle?.id ?? ''}
          onStyleChange={setOwnStyleId}
          overlays={(!overlayControl && listed) || noOverlayList}
          wmtsLayers={overlayControl ? noWmtsLayers : wmtsLayers}
          overlayState={overlayState}
          onOverlayChange={setOverlay}
          actions={<ScopeViewAction map={mapInstance} />}
        />
      </div>
    </div>
  );
}

const ignore = () => {};

// The map as the operator sent it. Overlays no longer listed, as the sender
// lost them or a WMTS layer was deleted, go.
function ScreenMapWidget({ options, link }: WidgetProps & { link: ScreenLink }) {
  const { selectedId, selectedUnitId } = useDashboard();
  const { overlays } = useOverlays();
  const { items: wmtsLayers } = useWmtsLayers();
  const { map, selection } = link.state;
  const control = useMemo(
    () => ({
      state: sentOverlayStates(map, [...(overlays?.overlays ?? []), ...wmtsLayers]),
      onChange: ignore,
    }),
    [map, overlays, wmtsLayers],
  );
  return (
    <MissionMap
      options={options}
      selectedId={selectedId}
      onSelect={ignore}
      selectedUnitId={selectedUnitId}
      onSelectUnit={ignore}
      overlayControl={control}
      sketchEditable={false}
      remote={remoteView(map, selection)}
    />
  );
}

function MapWidget({ options }: WidgetProps) {
  const link = useScreenLink();
  return link ? (
    <ScreenMapWidget options={options} link={link} />
  ) : (
    <UserMapWidget options={options} />
  );
}

// The context menu is useMapActions'.
function UserMapWidget({ options }: WidgetProps) {
  const { selectedId, selectedUnitId, update } = useDashboard();
  const { mission } = useSelectedMission();
  const actions = useMapActions(mission, (m) => update({ selectedId: m.id }));
  const [event, setEvent] = useState('');
  const [unitMenu, setUnitMenu] = useState<{ at: Point; unit: UnitMarker } | null>(null);
  const closeUnitMenu = useCallback(() => setUnitMenu(null), []);

  return (
    <>
      <MissionMap
        options={options}
        selectedId={selectedId}
        onSelect={(id) => update({ selectedId: id })}
        selectedUnitId={selectedUnitId}
        onSelectUnit={(id) => update({ selectedUnitId: id })}
        notice={
          actions.error && (
            <Alert severity="error" onClose={actions.clearError}>
              {actions.error}
            </Alert>
          )
        }
        sendable
        onContextMenu={actions.open}
        onUnitContextMenu={(at, unit) => setUnitMenu({ at, unit })}
      />
      <ContextMenu
        at={unitMenu?.at ?? null}
        onClose={closeUnitMenu}
        label={unitMenu?.unit.fullLabel}
      >
        {unitMenu && (
          <UnitLogEntryItem
            unit={{ id: unitMenu.unit.id, label: unitMenu.unit.fullLabel }}
            missionId={unitMenu.unit.missionId}
          />
        )}
      </ContextMenu>
      <ContextMenu at={actions.menu?.at ?? null} onClose={actions.closeMenu} label="Map">
        <MenuItem
          onClick={() => {
            setEvent('');
            actions.startCreate();
          }}
        >
          Create New Mission Here
        </MenuItem>
        <MenuItem
          icon={<LocationIcon />}
          disabled={!actions.canSetLocation}
          title={actions.selectedClosed ? 'The selected mission is closed' : undefined}
          onClick={() => void actions.setLocation()}
        >
          Set Location of Selected Mission
        </MenuItem>
      </ContextMenu>
      {actions.creating && (
        <ConfirmDialog
          title="New mission"
          message={
            <>
              <FieldRow id="map-new-mission-event" label="Occurred event" marked>
                <input
                  id="map-new-mission-event"
                  className="grow"
                  // Before the dialog's buttons, so it gets the focus.
                  autoFocus
                  value={event}
                  onChange={(e) => setEvent(e.target.value)}
                />
              </FieldRow>
              <SectionText>
                <span className="muted">At {formatPlace(actions.creating, actions.address)}</span>
              </SectionText>
            </>
          }
          confirmLabel="Create mission"
          onConfirm={() => actions.create(event)}
          onCancel={actions.cancelCreate}
        />
      )}
    </>
  );
}

export default MapWidget;
