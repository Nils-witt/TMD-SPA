import { describe, expect, it } from 'vitest';
import {
  accuracyText,
  accuracyThreshold,
  defaultAccuracyThresholdM,
  positionAccuracy,
} from './accuracy';
import type { ResolvedOptions } from '../widgetOptions';

describe('positionAccuracy', () => {
  it.each([
    { name: 'below the threshold', accuracy: 40, want: 'ok' },
    { name: 'at the threshold', accuracy: 100, want: 'ok' },
    { name: 'above the threshold', accuracy: 100.5, want: 'inaccurate' },
    { name: 'unknown', accuracy: null, want: 'unknown' },
  ])('$name', ({ accuracy, want }) => {
    expect(positionAccuracy(accuracy, 100)).toBe(want);
  });
});

describe('accuracyThreshold', () => {
  it.each([
    { name: 'a set value', value: 250, want: 250 },
    { name: 'zero', value: 0, want: defaultAccuracyThresholdM },
    { name: 'negative', value: -5, want: defaultAccuracyThresholdM },
    { name: 'not a number', value: 'x', want: defaultAccuracyThresholdM },
    { name: 'missing', value: undefined, want: defaultAccuracyThresholdM },
  ])('$name', ({ value, want }) => {
    const options: ResolvedOptions = value === undefined ? {} : { 'accuracy-threshold': value };
    expect(accuracyThreshold(options)).toBe(want);
  });
});

describe('accuracyText', () => {
  it('names the threshold only when above it', () => {
    expect(accuracyText(30, 100)).toBe('Position accurate to ±30 m');
    expect(accuracyText(1500, 100)).toBe('Position accurate to ±1.5 km, above the 100 m threshold');
    expect(accuracyText(null, 100)).toBe('Position accuracy unknown');
  });
});
