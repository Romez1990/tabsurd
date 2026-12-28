import { useSyncExternalStore } from 'react';
import { pendingAction } from './pending-action';

/** One operation can outlive a button (a remounted field or a queue switching views). */
function createSharedActions() {
  const active = new Map<string, { option: string; slow: boolean }>();
  const starting = new Set<string>();
  const listeners = new Set<() => void>();
  return {
    get: (key: string) => active.get(key),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    run(key: string, option: string, action: () => unknown) {
      if (active.has(key) || starting.has(key)) return;
      const run = pendingAction((state) => {
        if (state === 'idle') active.delete(key);
        else active.set(key, { option, slow: state === 'slow' });
        for (const notify of listeners) notify();
      });
      starting.add(key);
      try {
        return run(action);
      } finally {
        starting.delete(key);
      }
    },
  };
}

const actions = createSharedActions();

export function useSharedAction(key: string) {
  const read = () => actions.get(key);
  const current = useSyncExternalStore(actions.subscribe, read, read);
  return {
    run: (option: string, action: () => unknown) => actions.run(key, option, action),
    props: (option: string) => ({
      disabled: !!current,
      'aria-busy': !!current,
      loading: current?.option === option && current.slow,
    }),
  };
}
