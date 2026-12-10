import { describe, expect, it } from 'vitest';
import { scopeTypeOf } from './catalogs';

const entry = { id: 'a', name: 'A' } as Parameters<typeof scopeTypeOf>[0];

describe('scopeTypeOf', () => {
  it('returns the stored type', () => {
    expect(scopeTypeOf({ ...entry, type: 'training' } as typeof entry)).toBe('training');
    expect(scopeTypeOf({ ...entry, type: 'testing' } as typeof entry)).toBe('testing');
  });

  it('defaults to production without a type, as from an older API', () => {
    expect(scopeTypeOf(entry)).toBe('production');
  });

  it('treats an unknown value as production', () => {
    expect(scopeTypeOf({ ...entry, type: 'staging' } as unknown as typeof entry)).toBe(
      'production',
    );
  });
});
