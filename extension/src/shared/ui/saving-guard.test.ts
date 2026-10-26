import { describe, expect, it } from 'vitest';
import { type SavingState, savingBusy, savingReducer } from './saving-guard';

const IDLE: SavingState = { phase: 'idle', pending: 0 };

describe('savingReducer', () => {
  it('goes saving on start and stays saving while others are pending', () => {
    let state = savingReducer(IDLE, { type: 'start' });
    expect(state).toEqual({ phase: 'saving', pending: 1 });
    state = savingReducer(state, { type: 'start' });
    expect(state).toEqual({ phase: 'saving', pending: 2 });
    state = savingReducer(state, { type: 'settle', failed: false });
    expect(state).toEqual({ phase: 'saving', pending: 1 });
  });

  it('shows saved and then idle on grace only when nothing is pending', () => {
    let state = savingReducer(IDLE, { type: 'start' });
    state = savingReducer(state, { type: 'settle', failed: false });
    expect(state).toEqual({ phase: 'saved', pending: 0 });
    state = savingReducer(state, { type: 'grace' });
    expect(state).toEqual({ phase: 'idle', pending: 0 });
    // Grace during saving does not reset the phase.
    state = savingReducer({ phase: 'saving', pending: 1 }, { type: 'grace' });
    expect(state).toEqual({ phase: 'saving', pending: 1 });
  });

  it('a failed save keeps the failed mark while others are pending, and clears it when they settle ok', () => {
    let state = savingReducer(IDLE, { type: 'start' });
    state = savingReducer(state, { type: 'start' });
    state = savingReducer(state, { type: 'settle', failed: true });
    expect(state).toEqual({ phase: 'failed', pending: 1 });
    state = savingReducer(state, { type: 'settle', failed: false });
    // Everything saved after all: saved, not failed.
    expect(state).toEqual({ phase: 'saved', pending: 0 });
  });

  it('a failed save after ok saves shows failed too', () => {
    let state = savingReducer(IDLE, { type: 'start' });
    state = savingReducer(state, { type: 'settle', failed: true });
    expect(state).toEqual({ phase: 'failed', pending: 0 });
  });

  it('busy means warning before closing: saving or failed, not saved', () => {
    expect(savingBusy({ phase: 'idle', pending: 0 })).toBe(false);
    expect(savingBusy({ phase: 'saved', pending: 0 })).toBe(false);
    expect(savingBusy({ phase: 'saving', pending: 1 })).toBe(true);
    expect(savingBusy({ phase: 'failed', pending: 0 })).toBe(true);
  });
});
