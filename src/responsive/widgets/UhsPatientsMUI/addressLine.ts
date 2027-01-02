import type { TransportMission } from '@/api/transports';
import { addressValues } from '@/pages/dashboard/widgets/shared/addressEdits';

// Where a transport starts (address_) or leads to (destination_) on one line;
// empty while unknown.
export function addressLine(m: TransportMission, prefix: 'address_' | 'destination_'): string {
  const a = addressValues(m, prefix);
  return [a.object_name, [a.street, a.house_number].filter(Boolean).join(' '), a.city, a.district]
    .filter(Boolean)
    .join(', ');
}
