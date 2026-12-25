import { useCallback, useSyncExternalStore } from 'react';
import { onScreen } from '@/api/screenMode';
import type { SignSpec } from '@/api/sketches';
import { normalizeSign } from '@/api/sketches';
import { type Hidden, scopeOfFolder } from './model';
import { parsePanelSize } from './panelSize';

// Per browser, not worth an API setting: what each user hides, their colour
// presets and the sign they last drew. Every map of the window shares them.

const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();

function read<T>(key: string, parse: (v: unknown) => T): T {
  if (cache.has(key)) return cache.get(key) as T;
  let value: T;
  try {
    value = parse(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    value = parse(null);
  }
  cache.set(key, value);
  return value;
}

function write<T>(key: string, value: T | null) {
  cache.delete(key);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Without storage the choice lasts until reload.
    if (value !== null) cache.set(key, value);
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// Another tab's change.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key?.startsWith('universam.sketch')) {
      cache.delete(e.key);
      listeners.forEach((l) => l());
    }
  });
}

function usePref<T>(key: string, parse: (v: unknown) => T) {
  const value = useSyncExternalStore(subscribe, () => read(key, parse));
  const set = useCallback((v: T | null) => write(key, v), [key]);
  return [value, set] as const;
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

const noHidden: Hidden = { shapes: [], groups: [] };
const parseHidden = (v: unknown): Hidden => {
  if (!v || typeof v !== 'object') return noHidden;
  const o = v as Record<string, unknown>;
  return { shapes: strings(o.shapes), groups: strings(o.groups), scopes: strings(o.scopes) };
};

const flip = (list: readonly string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

// The shapes and groups hidden in the scope (null: Default), and the sub
// scopes' folders shown there. Toggling a folder flips whether it is shown.
export function useHidden(scope: string | null) {
  const [stored, set] = usePref(`universam.sketchHidden.${scope ?? ''}`, parseHidden);
  // What a user of the same browser hid is not hidden on a screen.
  const hidden = onScreen() ? noHidden : stored;
  const toggle = useCallback(
    (kind: 'shapes' | 'groups', id: string) => {
      const folder = kind === 'groups' ? scopeOfFolder(id) : null;
      if (folder !== null) set({ ...hidden, scopes: flip(hidden.scopes ?? [], folder) });
      else set({ ...hidden, [kind]: flip(hidden[kind], id) });
    },
    [hidden, set],
  );
  // Shows what the user hid; the sub scopes' folders stay as they are, as
  // they are hidden unless asked for.
  const showAll = useCallback(
    () => set(hidden.scopes?.length ? { shapes: [], groups: [], scopes: hidden.scopes } : null),
    [hidden, set],
  );
  return { hidden, toggle, showAll };
}

export const defaultColors = [
  '#d32f2f',
  '#f57c00',
  '#fbc02d',
  '#388e3c',
  '#1976d2',
  '#7b1fa2',
  '#000000',
] as const;
export const maxColors = 16;
export const isColor = (v: unknown): v is string =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v);

const parseColors = (v: unknown): readonly string[] => {
  const list = strings(v).filter(isColor).slice(0, maxColors);
  return list.length > 0 ? list : defaultColors;
};

// The palette; null restores the defaults.
export const useColorPresets = () => usePref('universam.sketchColors', parseColors);

// The default sign: a tactical formation of the fire brigade.
export const defaultSign: SignSpec = {
  grundzeichen: 'taktische-formation',
  organisation: 'feuerwehr',
};
const parseSign = (v: unknown): SignSpec => {
  if (!v || typeof v !== 'object') return defaultSign;
  const spec = normalizeSign(v as Record<string, unknown>);
  return spec.grundzeichen ? spec : defaultSign;
};

// The sign last drawn or edited, which the next one starts from.
export const useLastSign = () => usePref('universam.sketchSign', parseSign);

// The shapes panel's size; null: its default, as tall as its content.
export const usePanelSize = () => usePref('universam.sketchPanel', parsePanelSize);
