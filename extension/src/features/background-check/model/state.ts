import { liveQuery } from 'dexie';
import { useEffect } from 'react';
import { db } from '@/shared/db';
import { useVisibleState } from '@/shared/ui';

/** State of the background check of saved items (docs/extension/pages/saved.md, section 1). */
export interface CheckState {
  running: boolean;
  /** Checked out of `total`; `total` 0 means the check is still counting what to check. */
  checked: number;
  total: number;
  startedAt?: number;
  /** `undefined` clears it when a new check starts. */
  finishedAt?: number | undefined;
}

const STATE_KEY = 'backgroundCheck';
const IDLE: CheckState = { running: false, checked: 0, total: 0 };

export async function updateCheckState(change: Partial<CheckState>): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: STATE_KEY, value: { ...(await getCheckState()), ...change } });
  });
}

export async function getCheckState(): Promise<CheckState> {
  return ((await db.meta.get(STATE_KEY))?.value as CheckState | undefined) ?? IDLE;
}

/** The check state as it changes in the database, from any part of the extension; returns the unsubscribe function. */
export function watchCheckState(onState: (state: CheckState) => void): () => void {
  const subscription = liveQuery(() => getCheckState()).subscribe({ next: onState, error: () => {} });
  return () => subscription.unsubscribe();
}

/**
 * State for the settings page; the check runs in another extension page, so the database is the only shared place:
 * a `liveQuery` on its record wakes this subscription on every write, no polling. While the tab is hidden, the
 * last state is only remembered (the shared helper), one render on open.
 */
export function useCheckState(): CheckState | undefined {
  const [state, setState] = useVisibleState<CheckState | undefined>(undefined);
  useEffect(() => {
    const subscription = liveQuery(() => getCheckState()).subscribe({ next: setState, error: () => {} });
    return () => subscription.unsubscribe();
  }, [setState]);
  return state;
}
