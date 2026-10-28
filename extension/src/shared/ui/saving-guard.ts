/** Phases of the saving guard (docs/extension/technologies.md, section 2.6.3). */
export type SavingPhase = 'idle' | 'saving' | 'saved' | 'failed';

export interface SavingState {
  phase: SavingPhase;
  /** Saves in flight. */
  pending: number;
  /** Keys of the saves that failed and were not saved since: by a retry or a new write of the same key. */
  failed: string[];
}

export const SAVING_IDLE: SavingState = { phase: 'idle', pending: 0, failed: [] };

/** How long the spinner stays after the last save settles (docs/extension/technologies.md, section 2.6.3). */
export const SAVING_GRACE_MS = 1000;

export type SavingEvent = { type: 'start' } | { type: 'settle'; key: string; failed: boolean } | { type: 'grace' };

export function savingReducer(state: SavingState, event: SavingEvent): SavingState {
  switch (event.type) {
    case 'start': {
      const pending = state.pending + 1;
      return { ...state, phase: phaseOf(pending, state.failed, 'saving'), pending };
    }
    case 'settle': {
      const pending = Math.max(0, state.pending - 1);
      const others = state.failed.filter((k) => k !== event.key);
      // One failed save keeps the mark until that very key is saved; another key saved does not clear it.
      const failed = event.failed ? [...others, event.key] : others;
      return { phase: phaseOf(pending, failed, 'saved'), pending, failed };
    }
    case 'grace':
      return state.phase === 'saved' ? SAVING_IDLE : state;
  }
}

function phaseOf(pending: number, failed: string[], settled: 'saving' | 'saved'): SavingPhase {
  if (failed.length) return 'failed';
  return pending > 0 ? 'saving' : settled;
}

/** While this is true, the page warns before closing and the indicator is on. */
export function savingBusy(state: SavingState): boolean {
  return state.phase === 'saving' || state.phase === 'failed';
}
