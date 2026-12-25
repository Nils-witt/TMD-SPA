import { describe, expect, it } from 'vitest';
import { isAllowedKey } from './blockChanges';

const key = (k: string, mod: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mod,
});

describe('isAllowedKey', () => {
  it('lets scrolling and the browser through, nothing else', () => {
    for (const k of ['ArrowDown', 'PageUp', 'Home', 'F5', 'F11']) {
      expect(isAllowedKey(key(k))).toBe(true);
    }
    expect(isAllowedKey(key('r', { metaKey: true }))).toBe(true);
    for (const k of ['Enter', ' ', 'Tab', 'a', 'Escape', 'F']) {
      expect(isAllowedKey(key(k))).toBe(false);
    }
  });
});
