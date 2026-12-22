import { describe, expect, it } from 'vitest';
import { changedPaths } from './events';
import {
  missingMissionFields,
  missionFieldNames,
  missionSettingsPath,
  type RequirableMissionField,
} from './missionSettings';

describe('missingMissionFields', () => {
  it('requires nothing without settings', () => {
    expect(missingMissionFields({}, [])).toEqual([]);
  });

  it('lists absent, blank and null fields in the form’s order', () => {
    expect(
      missingMissionFields({ callee: '  ', mission_type: null, address_city: 'Bonn' }, [
        'address_coordinates',
        'address_city',
        'callee',
        'mission_type',
      ]),
    ).toEqual(['mission_type', 'callee', 'address_coordinates']);
  });

  it('accepts coordinates at 0, 0', () => {
    expect(
      missingMissionFields({ address_coordinates: { lat: 0, lon: 0 } }, ['address_coordinates']),
    ).toEqual([]);
  });

  it('leaves fields it does not know to the API', () => {
    expect(missingMissionFields({}, ['later' as RequirableMissionField])).toEqual([]);
  });
});

it('missionFieldNames tells the address from the destination', () => {
  expect(missionFieldNames(['destination_city', 'address_city', 'callee'])).toBe(
    'Callee, Address: City, Destination: City',
  );
});

it('a mission_settings event reloads the settings', () => {
  expect(changedPaths(['mission_settings'])(missionSettingsPath)).toBe(true);
  expect(changedPaths(['mission_settings'])('/api/v1/missions')).toBe(false);
});
