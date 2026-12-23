import { expect, it } from 'vitest';
import type { InstanceEntry } from '@/api/instances';
import { blankInstance, changedFields, inputOf } from './instanceForm';

it('sends only the changed fields, trimmed', () => {
  const entry = { ...blankInstance, id: 'i', name: 'ELW 1', updated_at: 'x' } as InstanceEntry;
  expect(changedFields(entry, inputOf(entry))).toEqual({});
  expect(changedFields(entry, { ...inputOf(entry), name: ' ELW 1 ', enabled: false })).toEqual({
    enabled: false,
  });
  expect(changedFields(entry, { ...inputOf(entry), api_url: ' https://a ' })).toEqual({
    api_url: 'https://a',
  });
});
