import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type { MissionUnit } from './missionUnits';
import { getResource } from './offlineStore';
import {
  elapsedText,
  formatPatientName,
  inboundUnits,
  linkBlocker,
  localDate,
  type Patient,
  patientAge,
  patientsListPath,
  transportUnitIn,
  transportUnitOptions,
  unlinkBlocker,
} from './patients';
import { createResourceCache } from './resource';

const patient = (over: Partial<Patient> = {}): Patient => ({
  id: 'p1',
  first_name: 'Jane',
  last_name: 'Doe',
  birth_date: '1980-05-17',
  event: null,
  missions: ['m1', 'm2'],
  closed_at: null,
  created_at: '2026-01-01T00:00:00.000Z',
  created_by: 'a',
  updated_at: '2026-01-01T00:00:00.000Z',
  updated_by: 'a',
  ...over,
});

describe('patientsListPath', () => {
  it('leaves out empty filters', () => {
    expect(patientsListPath({})).toBe('/api/v1/patients');
    expect(patientsListPath({ q: '  ', event: '', closed: false })).toBe('/api/v1/patients');
  });

  it('maps the scope: an ID, global for Default, nothing for Global', () => {
    expect(patientsListPath({ scope: 's1' })).toBe('/api/v1/patients?scope=s1');
    expect(patientsListPath({ scope: null })).toBe('/api/v1/patients?scope=global');
    expect(patientsListPath({ scope: undefined })).toBe('/api/v1/patients');
  });

  it('encodes every filter', () => {
    expect(patientsListPath({ mission: 'm1', q: ' Doe, Jane ', event: 'run', closed: true })).toBe(
      '/api/v1/patients?mission=m1&q=Doe%2C+Jane&event=run&closed=true',
    );
  });
});

describe('transport units', () => {
  const assignment = (id: string, over: Partial<MissionUnit> = {}): MissionUnit => ({
    id,
    mission: 'm1',
    unit_id: `unit-${id}`,
    unit_name: '',
    unit_call_sign: '',
    unit_function: '',
    released_at: null,
    released_by: '',
    created_at: '2026-01-01T00:00:00.000Z',
    created_by: 'a',
    updated_at: '2026-01-01T00:00:00.000Z',
    updated_by: 'a',
    ...over,
  });
  const transport = {
    mission: 'm1',
    mission_unit: 'a1',
    unit_id: 'u1',
    unit_name: 'RTW 1',
    unit_call_sign: '',
    released_at: null,
  };

  it('finds the unit of the mission', () => {
    const p = patient({ transport_units: [transport] });
    expect(transportUnitIn(p, 'm1')).toBe(transport);
    expect(transportUnitIn(p, 'm2')).toBeNull();
    // An older API.
    expect(transportUnitIn(patient(), 'm1')).toBeNull();
  });

  it('offers the units on the mission by name, without released ones', () => {
    const units = [
      assignment('a10', { unit_name: 'RTW 10' }),
      assignment('a2', { unit_name: 'RTW 2' }),
      assignment('a3', { unit_name: 'RTW 3', released_at: '2026-01-01T01:00:00.000Z' }),
    ];
    expect(transportUnitOptions(units, null)).toEqual([
      { value: 'a2', label: 'RTW 2' },
      { value: 'a10', label: 'RTW 10' },
    ]);
  });

  it('keeps the chosen unit once it is released', () => {
    const released = { ...transport, released_at: '2026-01-01T01:00:00.000Z' };
    expect(transportUnitOptions([assignment('a2', { unit_name: 'RTW 2' })], released)).toEqual([
      { value: 'a1', label: 'RTW 1 (released)' },
      { value: 'a2', label: 'RTW 2' },
    ]);
  });
});

describe('inboundUnits', () => {
  const uhs = {
    id: 't',
    name: 'Tent',
    active: true,
    since: '2026-01-01T00:00:00.000Z',
    arrived_at: null,
    in_scope: true,
  };
  const unit = (id: string, released_at: string | null = null) => ({
    mission: `m-${id}`,
    mission_unit: `a-${id}`,
    unit_id: id,
    unit_name: `RTW ${id}`,
    unit_call_sign: '',
    released_at,
  });

  it('names the units on their way with the patient', () => {
    const released = unit('1', '2026-01-01T01:00:00.000Z');
    expect(inboundUnits(patient({ uhs, transport_units: [released, unit('2')] }))).toBe('RTW 2');
  });

  it('is empty without a unit, for an older API and once arrived', () => {
    expect(inboundUnits(patient({ uhs, transport_units: [] }))).toBe('');
    expect(inboundUnits(patient({ uhs }))).toBe('');
    const arrived = { ...uhs, arrived_at: '2026-01-01T01:00:00.000Z' };
    expect(inboundUnits(patient({ uhs: arrived, transport_units: [unit('2')] }))).toBe('');
  });
});

describe('formatPatientName', () => {
  it('puts the last name first and names an unknown patient', () => {
    expect(formatPatientName(patient())).toBe('Doe, Jane');
    expect(formatPatientName(patient({ first_name: null }))).toBe('Doe');
    expect(formatPatientName(patient({ first_name: null, last_name: null }))).toBe('Unknown');
  });
});

describe('patientAge', () => {
  it('counts whole years', () => {
    expect(patientAge('1980-05-17', '2026-05-16')).toBe(45);
    expect(patientAge('1980-05-17', '2026-05-17')).toBe(46);
    expect(patientAge(null, '2026-05-17')).toBeNull();
    expect(patientAge('garbage', '2026-05-17')).toBeNull();
  });

  it('formats the local date', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('elapsedText', () => {
  it('uses the two largest units', () => {
    const since = '2026-05-17T10:00:00.000Z';
    const after = (minutes: number) => elapsedText(since, Date.parse(since) + minutes * 60_000);
    expect(after(-5)).toBe('0 min');
    expect(after(59.9)).toBe('59 min');
    expect(after(60)).toBe('1 h 00 min');
    expect(after(185)).toBe('3 h 05 min');
    expect(after(24 * 60 - 1)).toBe('23 h 59 min');
    expect(after(52 * 60)).toBe('2 d 4 h');
  });
});

describe('link rules', () => {
  it('keeps the last link and freezes closed missions', () => {
    expect(unlinkBlocker(patient(), { status: 'open' })).toBeNull();
    expect(unlinkBlocker(patient({ missions: ['m1'] }), { status: 'open' })).toMatch(
      /at least one/,
    );
    expect(unlinkBlocker(patient(), { status: 'closed' })).toMatch(/closed/);
  });

  it('links only to open missions not yet linked', () => {
    expect(linkBlocker(patient(), { id: 'm3', status: 'open' })).toBeNull();
    expect(linkBlocker(patient(), { id: 'm1', status: 'open' })).toMatch(/Already/);
    expect(linkBlocker(patient(), { id: 'm3', status: 'closed' })).toMatch(/closed/);
  });
});

describe('offline', () => {
  it('never stores a patients path, even in a persisting cache', async () => {
    const cache = createResourceCache({ persist: true });
    const path = patientsListPath({ mission: 'm1' });
    const fetch = vi.fn(() => Promise.resolve([patient()]));
    await cache.load(path, fetch, { persist: false });
    expect(cache.state(path).data).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 10));
    expect(await getResource(path)).toBeUndefined();
  });
});

describe('patientScope', async () => {
  const { patientScope } = await import('@/pages/dashboard/widgets/Patients/patientScope');
  it('sends the tab scope, Default as null, and none for Global or all scopes', () => {
    expect(patientScope({ global: false, scopeId: 's1' }, true)).toBe('s1');
    expect(patientScope({ global: false, scopeId: null }, true)).toBeNull();
    expect(patientScope({ global: true, scopeId: null }, true)).toBeUndefined();
    expect(patientScope({ global: false, scopeId: 's1' }, false)).toBeUndefined();
  });
});
