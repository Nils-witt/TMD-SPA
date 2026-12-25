import { describe, expect, it } from 'vitest';
import { bundleFileName, bundleSections, parseBundle } from './configBundle';

const file = (body: object) =>
  JSON.stringify({ format: 'universam-config', version: 2, exported_at: '', ...body });

describe('parseBundle', () => {
  it('reads a valid file and lists its sections', () => {
    const b = parseBundle(
      file({
        mission_types: [{ name: 'Fire', types: ['Car', { name: 'Building', description: 'x' }] }],
        logbook_types: ['Radio'],
        map_settings: { default_overlays: ['hydrants'] },
      }),
    );
    expect(bundleSections(b)).toEqual(['mission_types', 'logbook_types', 'map_settings']);
  });

  it('reads the overlays proposed for download, absent from older files', () => {
    const b = parseBundle(
      file({ map_settings: { default_overlays: ['a'], proposed_downloads: ['b'] } }),
    );
    expect(b.map_settings?.proposed_downloads).toEqual(['b']);
    expect(() =>
      parseBundle(file({ map_settings: { default_overlays: [], proposed_downloads: 'b' } })),
    ).toThrow('map_settings is invalid');
  });

  it('accepts a version 1 file', () => {
    expect(() => parseBundle(file({ version: 1 }))).not.toThrow();
  });

  it('rejects other files', () => {
    expect(() => parseBundle('nope')).toThrow('not JSON');
    expect(() => parseBundle('{"format":"other"}')).toThrow('not a TMD-SPA configuration');
    expect(() => parseBundle(file({ version: 5 }))).toThrow('Unsupported version 5');
  });

  it('reads the AAO sections', () => {
    const b = parseBundle(
      file({
        version: 3,
        unit_types: [{ name: 'RTW', function_code: '83', description: '' }],
        aao_rules: [
          {
            mission_type: { group: 'Rescue', type: 'Emergency' },
            max_distance_m: null,
            description: '',
            items: [{ unit_type: 'RTW', count: 2 }],
          },
        ],
        aao_substitutions: [{ rule: null, unit_type: 'RTW', substitute: 'KTW', priority: 0 }],
        aao_settings: { proposable_statuses: [1, 2] },
      }),
    );
    expect(bundleSections(b)).toEqual([
      'unit_types',
      'aao_rules',
      'aao_substitutions',
      'aao_settings',
    ]);
  });

  it('rejects invalid AAO entries', () => {
    expect(() =>
      parseBundle(
        file({
          unit_types: [{ name: 'RTW' }],
          aao_rules: [{ mission_type: 'Rescue', max_distance_m: 0, description: '', items: [] }],
          aao_substitutions: [{ rule: null, unit_type: 'RTW', substitute: 'KTW', priority: -1 }],
          aao_settings: { proposable_statuses: ['1'] },
        }),
      ),
    ).toThrow(
      'Invalid file: unit_types[0] is invalid; aao_rules[0] is invalid; aao_substitutions[0] is invalid; aao_settings is invalid',
    );
  });

  it('names every invalid entry', () => {
    expect(() =>
      parseBundle(
        file({
          logbook_types: ['ok', ' '],
          scopes: 'North',
          map_styles: [{ name: 'Base', url: 'https://x', is_default: 'yes' }],
          map_settings: {},
        }),
      ),
    ).toThrow(
      'Invalid file: logbook_types[1] is invalid; scopes is not a list; map_styles[0] is invalid; map_settings is invalid',
    );
  });
});

it('bundleFileName uses the date', () => {
  expect(bundleFileName(new Date('2026-11-14T12:00:00Z'))).toBe('universam-config-2026-11-14.json');
});
