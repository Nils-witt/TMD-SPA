import type { Screen } from '@/api/screens';

const pad = (n: number) => String(n).padStart(2, '0');

// The value of a datetime-local input, in local time and to the minute.
export const toLocalInput = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

// The date typed; null for none.
export function fromLocalInput(v: string): Date | null {
  const d = new Date(v);
  return v === '' || Number.isNaN(d.getTime()) ? null : d;
}

export const defaultLinkMs = 12 * 60 * 60_000;

// Why the link cannot end then; null when it can.
export function endProblem(end: Date | null, maxSeconds: number, now = Date.now()): string | null {
  if (!end) return 'Enter when the link ends.';
  if (end.getTime() <= now) return 'The end has to be in the future.';
  // The field counts in minutes, so the last one allowed is not refused.
  if (end.getTime() > now + maxSeconds * 1000 + 60_000) {
    return `A link lasts ${durationText(maxSeconds)} at most.`;
  }
  return null;
}

export function durationText(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  if (hours >= 48 && hours % 24 === 0) return `${hours / 24} days`;
  if (hours >= 1) return hours === 1 ? '1 hour' : `${hours} hours`;
  return `${Math.max(1, Math.floor(seconds / 60))} minutes`;
}

// Those to act on first: the ones waiting, then by name.
export const sortScreens = (screens: readonly Screen[]) =>
  screens.toSorted(
    (a, b) => Number(a.link !== null) - Number(b.link !== null) || a.name.localeCompare(b.name),
  );
