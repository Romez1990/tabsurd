export type PendingState = 'idle' | 'pending' | 'slow';

/** Lock synchronously, including reentrant calls before a React render. Keep user activation for browser dialogs. */
export function pendingAction(update: (state: PendingState) => void) {
  let locked = false;
  return async (action: () => unknown) => {
    if (locked) return;
    locked = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = action();
      if (!result || typeof result !== 'object' || !('then' in result) || typeof result.then !== 'function') return;
      update('pending');
      timer = setTimeout(() => update('slow'), 200);
      await result;
    } finally {
      locked = false;
      clearTimeout(timer);
      if (timer !== undefined) update('idle');
    }
  };
}
