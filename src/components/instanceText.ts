import type { Health } from '@/api/instanceSwitch';
import type { Instance } from '@/api/instances';

// The time, with the date unless it is today.
export function formatMoment(t: number): string {
  const d = new Date(t);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString()
    ? time
    : `${d.toLocaleDateString()} ${time}`;
}

// What is known of an instance, for the pickers; empty while it is being
// asked.
export function instanceHint(i: Instance, health: Health | undefined): string {
  if (!health) return '';
  if (!health.status) return 'Not reachable';
  if (i.kind === 'cloud') return 'Reachable';
  const synced = health.status.synced_at;
  return synced ? `Data from ${formatMoment(Date.parse(synced))}` : 'No data yet';
}

export const automaticHint = 'The cloud, or a local cache while it cannot be reached';
