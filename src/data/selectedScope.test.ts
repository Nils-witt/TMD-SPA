import { describe, expect, it } from 'vitest';
import { scopeOptionLabel } from './selectedScope';

describe('scopeOptionLabel', () => {
  it('names the type', () => {
    expect(scopeOptionLabel({ name: 'Exercise', type: 'training' })).toBe('Exercise (Training)');
  });

  it('counts a scope without a known type as production', () => {
    expect(scopeOptionLabel({ name: 'Default' })).toBe('Default (Production)');
    expect(scopeOptionLabel({ name: 'Old', type: 'staging' })).toBe('Old (Production)');
  });
});
