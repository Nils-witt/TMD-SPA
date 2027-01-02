import { useState } from 'react';

// The state of an Arrived button: busy while onArrive runs, and its error.
export function useArrive(onArrive: () => Promise<void>) {
  const [arriving, setArriving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const arrive = async () => {
    setArriving(true);
    try {
      await onArrive();
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setArriving(false);
    }
  };
  return { arriving, error, arrive };
}
