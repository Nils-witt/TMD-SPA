// The time ruler's arithmetic, without React or the DOM. Times are minutes
// since the epoch (fractional: a point's time keeps its seconds). Ticks and
// snapping follow local time, so hours and days line up with the clock.

// Tick and snap granularities, fine to coarse, in minutes.
export const STEPS = [1, 5, 15, 30, 60, 180, 360, 720, 1440] as const;
// The zoom buttons' stops, in hours visible across the tape.
export const LEVELS = [1, 3, 6, 12, 24, 72, 168, 336] as const;
export const MIN_SPAN = 1;
export const MAX_SPAN = 336;
// Ticks never closer than this, labels never closer than MIN_LABEL_PX.
const MIN_TICK_PX = 10;
const MIN_LABEL_PX = 72;
const LABEL_EVERY = [1, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080];

export const toMinutes = (ms: number) => ms / 60_000;
export const toMs = (minutes: number) => minutes * 60_000;

// The local clock is offset from UTC by this many minutes at t; DST changes
// it, so ticks far from the playhead may be an hour off for a moment.
const localOffset = (t: number) => -new Date(toMs(t)).getTimezoneOffset();

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Pixels per minute with span hours across width pixels. */
export const pxPerMinute = (width: number, span: number) => width / (span * 60);

/** The finest step whose ticks are at least MIN_TICK_PX apart. */
export const stepFor = (ppm: number): number => STEPS.find((s) => s * ppm >= MIN_TICK_PX) ?? 1440;

/** t rounded to the nearest multiple of step in local time. */
export const snapToStep = (t: number, step: number) => {
  const off = localOffset(t);
  return Math.round((t + off) / step) * step - off;
};

export type TickLevel = 'day' | 'hour' | 'half' | 'quarter' | 'five' | 'minute';

export type Tick = {
  t: number;
  x: number;
  level: TickLevel;
  // Whether the tick carries a label; a day's carries the date.
  label: boolean;
};

const levelOf = (local: number): TickLevel => {
  const m = ((local % 1440) + 1440) % 1440;
  if (m === 0) return 'day';
  if (m % 60 === 0) return 'hour';
  if (m % 30 === 0) return 'half';
  if (m % 15 === 0) return 'quarter';
  if (m % 5 === 0) return 'five';
  return 'minute';
};

/** The ticks across a tape width pixels wide with pos under its centre. */
export function ticks(pos: number, width: number, span: number): Tick[] {
  const ppm = pxPerMinute(width, span);
  const step = stepFor(ppm);
  const labelEvery = LABEL_EVERY.find((n) => n % step === 0 && n * ppm >= MIN_LABEL_PX) ?? 10080;
  const off = localOffset(pos);
  const half = width / 2 / ppm + step;
  const first = Math.ceil((pos + off - half) / step) * step;
  const last = Math.floor((pos + off + half) / step) * step;
  const out: Tick[] = [];
  for (let local = first; local <= last; local += step) {
    const t = local - off;
    out.push({
      t,
      x: width / 2 + (t - pos) * ppm,
      level: levelOf(local),
      // Labels every 2 or 7 days count from the epoch, not from a weekday.
      label: ((local % labelEvery) + labelEvery) % labelEvery === 0,
    });
  }
  return out;
}

/** The zoom stop after span, inwards or outwards. */
export const nextLevel = (span: number, inwards: boolean, maxSpan: number) => {
  const l = inwards
    ? LEVELS.toReversed().find((h) => h < span - 0.01)
    : LEVELS.find((h) => h > span + 0.01);
  return clamp(l ?? (inwards ? MIN_SPAN : maxSpan), MIN_SPAN, maxSpan);
};

/**
 * The index of the last time at or before t in times (sorted, ascending),
 * or -1 when every time is later.
 */
export function lastAtOrBefore(times: readonly number[], t: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((times[mid] ?? Infinity) <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** The time in times nearest to t if it is within px pixels, else null. */
export function nearby(times: readonly number[], t: number, ppm: number, px: number) {
  const i = lastAtOrBefore(times, t);
  let best: number | null = null;
  for (const c of [times[i], times[i + 1]]) {
    if (c === undefined) continue;
    if (Math.abs(c - t) * ppm <= px && (best === null || Math.abs(c - t) < Math.abs(best - t)))
      best = c;
  }
  return best;
}

export const stepText = (s: number) =>
  s >= 1440 ? `${s / 1440} d` : s >= 60 ? `${s / 60} h` : `${s} min`;

export const spanText = (h: number) =>
  h < 1.95
    ? `${Math.round(h * 60)} min`
    : h < 47.5
      ? `${Math.round(h)} h`
      : `${Math.round(h / 24)} d`;
