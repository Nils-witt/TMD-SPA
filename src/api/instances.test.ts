import { describe, expect, it } from 'vitest';
import type { InstanceUrls } from './client';
import {
  buildInstances,
  compareData,
  homeId,
  type InstanceEntry,
  type InstanceStatus,
  parseInstanceStatus,
} from './instances';

const same = (url: string) => ({ oidc: url, mtls: url });
const home: InstanceUrls = {
  api: same('https://api.cloud'),
  address: same('https://address.config'),
  tiles: same(''),
};

const entry = (over: Partial<InstanceEntry>): InstanceEntry => ({
  id: 'i',
  name: 'ELW 1',
  kind: 'cache',
  server_id: '',
  public_key: '',
  api_url: 'https://api.elw1',
  mtls_api_url: '',
  address_url: '',
  mtls_address_url: '',
  tiles_url: '',
  mtls_tiles_url: '',
  units_url: '',
  enabled: true,
  created_at: '',
  created_by: '',
  updated_at: '',
  updated_by: '',
  ...over,
});

const status = (over: Partial<InstanceStatus>): InstanceStatus => ({
  kind: 'cache',
  server_id: '',
  epoch: 'a',
  position: 1,
  synced_at: null,
  ...over,
});

describe('buildInstances', () => {
  it("has only config.json's instance without a list", () => {
    expect(buildInstances([], null, home)).toEqual([
      { id: homeId, name: 'Cloud', kind: 'cloud', serverId: '', urls: home },
    ]);
  });

  it("keeps config.json's instance once when the list has it", () => {
    const list = buildInstances(
      [
        entry({ id: 'elw' }),
        entry({ id: 'c', name: 'Zentrale', kind: 'cloud', api_url: 'https://api.cloud/' }),
      ],
      null,
      home,
    );
    expect(list.map((i) => [i.id, i.name, i.kind])).toEqual([
      [homeId, 'Zentrale', 'cloud'],
      ['elw', 'ELW 1', 'cache'],
    ]);
    // The list left its address directory empty.
    expect(list[0].urls.address.oidc).toBe('https://address.config');
  });

  it("puts the cloud first when config.json's instance is a cache", () => {
    const list = buildInstances(
      [
        entry({ id: 'elw', server_id: 'srv', api_url: 'https://other.name' }),
        entry({ id: 'c', name: 'Cloud', kind: 'cloud', api_url: 'https://api.main' }),
      ],
      status({ server_id: 'srv' }),
      home,
    );
    expect(list.map((i) => [i.id, i.kind])).toEqual([
      ['c', 'cloud'],
      [homeId, 'cache'],
    ]);
  });

  it('leaves out disabled instances and URLs that are none', () => {
    const list = buildInstances(
      [
        entry({ id: 'off', enabled: false }),
        entry({ id: 'bad', api_url: 'javascript:alert(1)' }),
        entry({ id: 'text', api_url: 'elw1' }),
      ],
      null,
      home,
    );
    expect(list.map((i) => i.id)).toEqual([homeId]);
  });

  it("takes the client certificate URL config.json's instance lacks from the list", () => {
    const own = entry({
      kind: 'cloud',
      api_url: 'https://api.cloud',
      mtls_api_url: 'https://mtls.api.cloud/',
    });
    expect(buildInstances([own], null, home)[0].urls.api).toEqual({
      oidc: 'https://api.cloud',
      mtls: 'https://mtls.api.cloud',
    });

    const api = { oidc: 'https://api.cloud', mtls: 'https://mtls.config' };
    expect(buildInstances([own], null, { ...home, api })[0].urls.api).toEqual(api);
  });

  it("falls back to an instance's own URLs for client certificates", () => {
    const [, cache] = buildInstances([entry({ tiles_url: 'https://tiles.elw1/' })], null, home);
    expect(cache?.urls).toEqual({
      api: same('https://api.elw1'),
      address: same(''),
      tiles: same('https://tiles.elw1'),
    });
  });
});

describe('instance status', () => {
  it('compares positions only within an epoch', () => {
    expect(compareData(status({ position: 5 }), status({ position: 3 }))).toBeGreaterThan(0);
    expect(
      compareData(status({ epoch: 'a', position: 9 }), status({ epoch: 'b', position: 1 })),
    ).toBeLessThan(0);
  });

  it('takes no other answer for one', () => {
    expect(parseInstanceStatus({ status: 'ok' })).toBeNull();
    expect(parseInstanceStatus('<html>')).toBeNull();
    expect(parseInstanceStatus({ kind: '', server_id: 's' })?.kind).toBe('');
  });
});
