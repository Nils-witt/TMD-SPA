export type PanelSize = { width: number; height: number };

export const minPanelSize: PanelSize = { width: 192, height: 128 };

// The panel is pinned top right, so its bottom-left corner is the one that
// moves: dragging left widens it, dragging down makes it taller. max is what
// the map leaves free, so a drag past the edge does not grow it unseen.
export function resizePanel(start: PanelSize, dx: number, dy: number, max: PanelSize): PanelSize {
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));
  return {
    width: clamp(start.width - dx, minPanelSize.width, Math.max(minPanelSize.width, max.width)),
    height: clamp(
      start.height + dy,
      minPanelSize.height,
      Math.max(minPanelSize.height, max.height),
    ),
  };
}

export function parsePanelSize(v: unknown): PanelSize | null {
  if (!v || typeof v !== 'object') return null;
  const { width, height } = v as Record<string, unknown>;
  if (typeof width !== 'number' || typeof height !== 'number') return null;
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  return {
    width: Math.max(minPanelSize.width, Math.round(width)),
    height: Math.max(minPanelSize.height, Math.round(height)),
  };
}

export type Padding = { top: number; right: number; bottom: number; left: number };

const focusMargin = 48;

// The room around a shape the map zooms to, keeping it clear of the panel on
// the right (covered: px from the map's right edge to the panel's left). On a
// map too narrow for both, the panel is ignored, as MapLibre refuses padding
// that leaves no room.
export function focusPadding(map: { width: number; height: number }, covered: number): Padding {
  const m = Math.min(focusMargin, map.width / 4, map.height / 4);
  const right = covered + m;
  return map.width - right - m >= map.width / 3
    ? { top: m, right, bottom: m, left: m }
    : { top: m, right: m, bottom: m, left: m };
}
