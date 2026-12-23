import type { InstanceEntry, InstanceInput } from '@/api/instances';

export const blankInstance: InstanceInput = {
  name: '',
  kind: 'cache',
  server_id: '',
  public_key: '',
  api_url: '',
  mtls_api_url: '',
  address_url: '',
  mtls_address_url: '',
  tiles_url: '',
  mtls_tiles_url: '',
  units_url: '',
  enabled: true,
};

const keys = Object.keys(blankInstance) as (keyof InstanceInput)[];

const pick = (from: InstanceInput, wanted: (key: keyof InstanceInput) => boolean) =>
  Object.fromEntries(keys.filter(wanted).map((k) => [k, from[k]])) as Partial<InstanceInput>;

export const inputOf = (e: InstanceEntry) => pick(e, () => true) as InstanceInput;

export const trimmed = (v: InstanceInput) =>
  Object.fromEntries(
    Object.entries(v).map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x]),
  ) as InstanceInput;

// Only what differs: the merge patch then leaves what someone else changed.
export function changedFields(entry: InstanceEntry, values: InstanceInput): Partial<InstanceInput> {
  const next = trimmed(values);
  const before = trimmed(inputOf(entry));
  return pick(next, (k) => next[k] !== before[k]);
}
