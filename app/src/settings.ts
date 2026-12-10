import { useCallback, useState } from 'react';
import Storage from 'expo-sqlite/kv-store';

export type Unit = 'm' | 'yd';

const UNIT_KEY = 'distanceUnit';

/** Distance unit preference, persisted on the device. Defaults to metres (Australian courses). */
export function useUnit(): [Unit, () => void] {
  const [unit, setUnit] = useState<Unit>(() => (Storage.getItemSync(UNIT_KEY) === 'yd' ? 'yd' : 'm'));
  const toggle = useCallback(() => {
    setUnit((u) => {
      const next: Unit = u === 'm' ? 'yd' : 'm';
      Storage.setItemSync(UNIT_KEY, next);
      return next;
    });
  }, []);
  return [unit, toggle];
}
