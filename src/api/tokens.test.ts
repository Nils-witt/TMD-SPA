import { describe, expect, it } from 'vitest';
import {
  endOfDay,
  functionGrant,
  grantMatches,
  hasPlaceholder,
  isExpired,
  lastExpiryDay,
  localDay,
  longestLifetime,
  parseGrants,
} from './tokens';

describe('functionGrant', () => {
  it('names the Default scope global', () => {
    expect(functionGrant('f1', '')).toBe('function:f1@global');
    expect(functionGrant('f1', 's1')).toBe('function:f1@s1');
  });
});

describe('grantMatches', () => {
  it('matches a plain scope exactly', () => {
    expect(grantMatches('missions.view', 'missions.view')).toBe(true);
    expect(grantMatches('missions.view', 'missionsXview')).toBe(false);
    expect(grantMatches('missions.view', 'missions.view.all')).toBe(false);
  });

  it('fills each placeholder with a value without spaces or braces', () => {
    const scope = 'function:{id}@{scope}';
    expect(grantMatches(scope, 'function:abc@global')).toBe(true);
    expect(grantMatches(scope, 'function:@global')).toBe(false);
    expect(grantMatches(scope, 'function:a b@global')).toBe(false);
    expect(grantMatches(scope, 'function:{x}@global')).toBe(false);
  });
});

it('tells scopes with placeholders', () => {
  expect(hasPlaceholder('map:{id}')).toBe(true);
  expect(hasPlaceholder('maps:read')).toBe(false);
});

it('parses grants separated by commas or white space', () => {
  expect(parseGrants(' a, b\nc  ,, ')).toEqual(['a', 'b', 'c']);
  expect(parseGrants('')).toEqual([]);
});

describe('endOfDay', () => {
  it('is null without a day', () => {
    expect(endOfDay('')).toBeNull();
  });

  it('ends the day in local time', () => {
    const d = new Date(endOfDay('2027-03-04') as string);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2027, 2, 4, 23, 59,
    ]);
  });
});

it('tells expired tokens', () => {
  const now = Date.parse('2027-01-02T00:00:00Z');
  expect(isExpired({ expires_at: null }, now)).toBe(false);
  expect(isExpired({ expires_at: '2027-01-01T00:00:00.000Z' }, now)).toBe(true);
  expect(isExpired({ expires_at: '2027-01-03T00:00:00.000Z' }, now)).toBe(false);
});

it('writes a local day as a date input does', () => {
  expect(localDay(new Date(2027, 0, 5, 23, 30))).toBe('2027-01-05');
  expect(endOfDay(localDay(new Date(2027, 11, 31)))).toBe(
    new Date(2027, 11, 31, 23, 59, 59, 999).toISOString(),
  );
});

describe('token limits', () => {
  const limits = (max: number | null) => ({ max_lifetime_seconds: max, login_required: false });
  const now = new Date(2027, 0, 10, 12);

  it('ends the last day before the limit', () => {
    const last = lastExpiryDay(limits(30 * 86400), now);
    expect(last).toBe('2027-02-08');
    const end = Date.parse(endOfDay(last ?? '') ?? '');
    expect(end).toBeLessThan(now.getTime() + 30 * 86400 * 1000);
    expect(lastExpiryDay(limits(null), now)).toBeUndefined();
  });

  it('names the longest lifetime', () => {
    expect(longestLifetime(limits(365 * 86400))).toBe('365 days');
    expect(longestLifetime(limits(3600))).toBe('1 hour');
    expect(longestLifetime(limits(null))).toBeNull();
  });
});
