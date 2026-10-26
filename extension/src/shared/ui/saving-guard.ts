/** Phases of the saving guard (docs/extension/technologies.md, section 2.6.3). */
export type SavingPhase = 'idle' | 'saving' | 'saved' | 'failed';

export interface SavingState {
  phase: SavingPhase;
  /** Saves in flight. */
  pending: number;
}

/** How long the spinner stays after the last save settles (docs/extension/technologies.md, section 2.6.3). */
export const SAVING_GRACE_MS = 1000;

export type SavingEvent = { type: 'start' } | { type: 'settle'; failed: boolean } | { type: 'grace' };

export function savingReducer(state: SavingState, event: SavingEvent): SavingState {
  switch (event.type) {
    case 'start':
      return { phase: 'saving', pending: state.pending + 1 };
    case 'settle': {
      const pending = Math.max(0, state.pending - 1);
      if (event.failed) return { phase: 'failed', pending };
      // A failed save keeps its mark even when others are still in flight.
      if (state.phase === 'failed' && pending > 0) return { phase: 'failed', pending };
      return pending > 0 ? { phase: 'saving', pending } : { phase: 'saved', pending: 0 };
    }
    case 'grace':
      return state.phase === 'saved' && state.pending === 0 ? { phase: 'idle', pending: 0 } : state;
  }
}

/** While this is true, the page warns before closing and the indicator is on. */
export function savingBusy(state: SavingState): boolean {
  return state.phase === 'saving' || state.phase === 'failed';
}
