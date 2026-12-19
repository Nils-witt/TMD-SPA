import {
  type ComponentType,
  einheiten,
  erzeugeTaktischesZeichen,
  fachaufgaben,
  funktionen,
  grundzeichen,
  organisationen,
  symbole,
  type TaktischesZeichen,
  verwaltungsstufen,
} from '@taktische-zeichen/core';
import { type SignPart, type SignSpec, signPartLimits } from '@/api/sketches';

// Rendering is costly and the map renders on every change, so each sign is
// rendered once per spec.
const rendered = new Map<string, string | null>();

export const signKey = (spec: SignSpec) =>
  JSON.stringify(Object.entries(spec).toSorted(([a], [b]) => a.localeCompare(b)));

// The sign as an SVG data URL; null for one the library cannot render, e.g.
// an id a later version dropped.
export function signUrl(spec: SignSpec): string | null {
  const key = signKey(spec);
  let url = rendered.get(key);
  if (url === undefined) {
    try {
      url = erzeugeTaktischesZeichen(spec as TaktischesZeichen).dataUrl;
    } catch {
      url = null;
    }
    rendered.set(key, url);
  }
  return url;
}

export type Choice = { id: string; label: string; deprecated: boolean };
const choices = (list: readonly { id: string; label: string; deprecated?: boolean | string }[]) =>
  list
    .map((x) => ({ id: x.id, label: x.label, deprecated: Boolean(x.deprecated) }))
    .toSorted((a, b) => a.label.localeCompare(b.label));

export const grundzeichenChoices = choices(grundzeichen);

// The catalogs a select offers, by the part it sets.
export const partChoices: Partial<Record<SignPart, Choice[]>> = {
  grundzeichen: grundzeichenChoices,
  organisation: choices(organisationen),
  fachaufgabe: choices(fachaufgaben),
  einheit: choices(einheiten),
  verwaltungsstufe: choices(verwaltungsstufen),
  funktion: choices(funktionen),
  symbol: choices(symbole),
};

// The parts the sign editor offers for a base shape, in the order shown. A
// part follows the component the base shape accepts: text goes with the
// symbol, the organisation's name with the organisation.
const partsOf: Record<ComponentType, SignPart[]> = {
  organisation: ['organisation', 'organisationName'],
  fachaufgabe: ['fachaufgabe'],
  einheit: ['einheit'],
  verwaltungsstufe: ['verwaltungsstufe'],
  funktion: ['funktion'],
  symbol: ['symbol', 'text'],
  name: ['name'],
  typ: ['typ'],
  farbe: ['farbe'],
};
const order: ComponentType[] = [
  'organisation',
  'fachaufgabe',
  'einheit',
  'verwaltungsstufe',
  'funktion',
  'symbol',
  'typ',
  'name',
  'farbe',
];

export function acceptedParts(grundzeichenId: string | undefined): SignPart[] {
  const g = grundzeichen.find((x) => x.id === grundzeichenId);
  const accepts = g?.accepts ?? [];
  return order.filter((c) => accepts.includes(c)).flatMap((c) => partsOf[c]);
}

// Leaves out what the base shape does not show, so the stored spec is what
// the sign shows.
export function pruneSign(spec: SignSpec): SignSpec {
  const allowed = new Set<SignPart>(['grundzeichen', ...acceptedParts(spec.grundzeichen)]);
  return Object.fromEntries(
    Object.entries(spec).filter(([k, v]) => allowed.has(k as SignPart) && v),
  ) as SignSpec;
}

// Whether the sign shows a name, which then is the shape's name too.
export const showsName = (spec: SignSpec) => acceptedParts(spec.grundzeichen).includes('name');

export const signLabel = (spec: SignSpec) =>
  grundzeichenChoices.find((c) => c.id === spec.grundzeichen)?.label ?? 'Tactical sign';

// When the sign shows a name, it is the shape's name.
export function withSignName(spec: SignSpec, name: string): SignSpec {
  return showsName(spec)
    ? { ...spec, name: Array.from(name).slice(0, signPartLimits.name).join('') }
    : spec;
}
