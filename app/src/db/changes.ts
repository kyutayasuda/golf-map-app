import { useSyncExternalStore } from 'react';

// Every database write calls changed(); hooks that read the database depend on useDbVersion() so
// any mounted screen re-queries after a write anywhere in the app.

let version = 0;
const listeners = new Set<() => void>();

export function changed() {
  version++;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const useDbVersion = () => useSyncExternalStore(subscribe, () => version);
