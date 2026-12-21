import { formatDistance } from './distance';
import type { ResolvedOptions, WidgetOption } from '../widgetOptions';

// How far a unit's reported position may be off, in metres, before the Map
// and Proposed Units warn that it, and so its distance, is not reliable.

export const defaultAccuracyThresholdM = 100;

// The accuracy-threshold option of the Map and Proposed Units widgets.
export const accuracyThresholdOption: WidgetOption = {
  key: 'accuracy-threshold',
  label: 'Position accuracy threshold (m)',
  type: 'number',
  default: defaultAccuracyThresholdM,
  min: 1,
  max: 100000,
};

// The option's value, or the default when it is not a positive number.
export function accuracyThreshold(options: ResolvedOptions): number {
  const v = Number(options[accuracyThresholdOption.key]);
  return Number.isFinite(v) && v > 0 ? v : defaultAccuracyThresholdM;
}

// unknown: the units server reported no accuracy for the position.
export type PositionAccuracy = 'ok' | 'inaccurate' | 'unknown';

export function positionAccuracy(accuracyM: number | null, thresholdM: number): PositionAccuracy {
  if (accuracyM === null) return 'unknown';
  return accuracyM > thresholdM ? 'inaccurate' : 'ok';
}

export const formatAccuracy = (m: number) => `±${formatDistance(m)}`;

// For a tooltip or an accessible name.
export function accuracyText(accuracyM: number | null, thresholdM: number): string {
  if (accuracyM === null) return 'Position accuracy unknown';
  const text = `Position accurate to ${formatAccuracy(accuracyM)}`;
  return accuracyM > thresholdM
    ? `${text}, above the ${formatDistance(thresholdM)} threshold`
    : text;
}
