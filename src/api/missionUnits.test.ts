import { afterEach, describe, expect, it, vi } from 'vitest';
import { missionUnitsApi } from './missionUnits';
import { request } from './client';

vi.mock('./client', () => ({ request: vi.fn(() => Promise.resolve()) }));

afterEach(() => vi.clearAllMocks());

describe('notify', () => {
  it('names what an update changed', async () => {
    await missionUnitsApi.notify('a/1', { kind: 'mission_update', changed: ['address'] });
    expect(request).toHaveBeenCalledWith('/api/v1/mission-units/a%2F1/notify', {
      method: 'POST',
      body: '{"kind":"mission_update","changed":["address"]}',
    });
  });

  it('leaves out a reason not given', async () => {
    await missionUnitsApi.notify('a1', { kind: 'mission_abort', reason: undefined });
    expect(request).toHaveBeenCalledWith('/api/v1/mission-units/a1/notify', {
      method: 'POST',
      body: '{"kind":"mission_abort"}',
    });
  });
});
