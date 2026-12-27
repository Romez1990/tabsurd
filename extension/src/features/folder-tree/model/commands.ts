import { errorText } from '@/shared/lib';

type State = { pending: boolean; slow: boolean; error: string };
const idle: State = { pending: false, slow: false, error: '' };

// Concurrent forms in this page share only the in-flight operation. Errors belong to the initiating tree.
const inFlight = new Map<string, Promise<void>>();

export function createCommands(pending = inFlight) {
  const states = new Map<string, State>();
  const listeners = new Set<() => void>();
  const publish = (key: string, state: State) => {
    if (state === idle) states.delete(key);
    else states.set(key, state);
    for (const notify of listeners) notify();
  };
  return {
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    get(key: string) {
      return states.get(key) ?? idle;
    },
    async run(key: string, action: () => Promise<void>) {
      if (states.get(key)?.pending) return;
      const busy = { ...idle, pending: true };
      const task = pending.get(key) ?? Promise.resolve().then(action);
      pending.set(key, task);
      publish(key, busy);
      const timer = setTimeout(() => publish(key, { ...busy, slow: true }), 200);
      let result = idle;
      try {
        await task;
      } catch (error) {
        result = { ...idle, error: errorText(error) };
      } finally {
        clearTimeout(timer);
        if (pending.get(key) === task) pending.delete(key);
        publish(key, result);
      }
    },
  };
}
export type Commands = ReturnType<typeof createCommands>;
