import { describe, expect, it } from 'vitest';
import {
  inboundMissions,
  type TransportRequest,
  isTransportOpen,
  transportBlocker,
  transportUnitsLine,
} from './transports';

const request = (status: TransportRequest['mission']['status']) =>
  ({ mission: { status } }) as TransportRequest;
const arrived = { uhs: { arrived_at: '2026-11-18T10:00:00.000Z' } };
const ok = { canEdit: true, readOnly: false };

describe('transports', () => {
  it('counts a request open until its mission is done or closed', () => {
    expect(isTransportOpen(request('open'))).toBe(true);
    expect(isTransportOpen(request('in-progress'))).toBe(true);
    expect(isTransportOpen(request('done'))).toBe(false);
    expect(isTransportOpen(request('closed'))).toBe(false);
  });

  it('counts the missions no request created as inbound', () => {
    const run = { id: 'run', name: 'Run' };
    const ambulance = { id: 'amb', name: 'Ambulance' };
    const requests = [{ mission: { id: 'amb' } }] as TransportRequest[];
    const inbound = { ...run, unit: '' };
    expect(inboundMissions({ other_missions: [run, ambulance] }, requests)).toEqual([inbound]);
    expect(inboundMissions({ other_missions: [run] }, [])).toEqual([inbound]);
    const unit = {
      mission: 'run',
      mission_unit: 'a1',
      unit_id: 'u1',
      unit_name: 'RTW 1',
      unit_call_sign: '',
      released_at: null,
    };
    expect(inboundMissions({ other_missions: [run], transport_units: [unit] }, [])).toEqual([
      { ...run, unit: 'RTW 1' },
    ]);
    expect(inboundMissions({}, requests)).toEqual([]);
  });

  it('names the units by call sign, else by name', () => {
    const rtw1 = { unit_id: 'u1', unit_name: 'RTW 1', unit_call_sign: 'Rotkreuz 83-1' };
    const rtw2 = { unit_id: 'u2', unit_name: 'RTW 2', unit_call_sign: '' };
    expect(transportUnitsLine({ ...request('open'), units: [rtw1] })).toBe('Unit: Rotkreuz 83-1');
    expect(transportUnitsLine({ ...request('open'), units: [rtw1, rtw2] })).toBe(
      'Units: Rotkreuz 83-1, RTW 2',
    );
    expect(transportUnitsLine({ ...request('open'), units: [] })).toMatch(/No unit/);
    expect(transportUnitsLine({ ...request('closed'), units: [] })).toBe('');
    expect(transportUnitsLine(request('open'))).toBe('');
  });

  it('allows a request for an arrived patient without an open one', () => {
    expect(transportBlocker(arrived, null, ok)).toBeNull();
    expect(transportBlocker(arrived, request('done'), ok)).toBeNull();
    expect(transportBlocker(arrived, request('open'), ok)).toMatch(/already/);
    expect(transportBlocker({ uhs: { arrived_at: null } }, null, ok)).toMatch(/arrived/);
    expect(transportBlocker({ uhs: null }, null, ok)).toMatch(/no UHS/);
    expect(transportBlocker(arrived, undefined, ok)).not.toBeNull();
    expect(transportBlocker(arrived, null, { canEdit: false, readOnly: false })).toMatch(
      /patients\.edit/,
    );
    expect(transportBlocker(arrived, null, { canEdit: true, readOnly: true })).toMatch(/offline/);
  });
});
