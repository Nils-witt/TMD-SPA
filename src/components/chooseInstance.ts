import { pinInstance } from '@/api/instanceSwitch';
import { openEdits } from '@/api/openEdits';

// Pins an instance (null: automatic) from a picker. Switching starts the
// views over, so unsaved input is asked about first.
export function choosePinned(id: string | null) {
  if (
    openEdits.open() &&
    !window.confirm('Switch the instance? Input that is not saved yet will be lost.')
  ) {
    return;
  }
  void pinInstance(id);
}
