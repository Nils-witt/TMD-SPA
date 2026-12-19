import { describe, expect, it } from 'vitest';
import { acceptedParts, pruneSign, showsName, withSignName } from './signs';

describe('acceptedParts', () => {
  it('pairs each accepted component with its parts', () => {
    expect(acceptedParts('anlass')).toEqual(['symbol', 'text']);
    expect(acceptedParts('gebaeude')).toContain('organisationName');
  });

  it('accepts nothing for an unknown base shape', () => {
    expect(acceptedParts('no-such-shape')).toEqual([]);
    expect(acceptedParts(undefined)).toEqual([]);
  });
});

describe('pruneSign', () => {
  it('drops parts the base shape does not show, and empty ones', () => {
    expect(
      pruneSign({
        grundzeichen: 'anlass',
        symbol: 'feuer',
        name: 'A',
        organisation: 'thw',
        text: '',
      }),
    ).toEqual({ grundzeichen: 'anlass', symbol: 'feuer' });
  });
});

describe('withSignName', () => {
  it('sets the name where the sign shows one, cut to its limit', () => {
    const spec = { grundzeichen: 'taktische-formation' };
    expect(showsName(spec)).toBe(true);
    expect(withSignName(spec, 'x'.repeat(30)).name).toHaveLength(24);
  });

  it('leaves a sign without a name alone', () => {
    const spec = { grundzeichen: 'anlass' };
    expect(withSignName(spec, 'Fire')).toBe(spec);
  });
});
