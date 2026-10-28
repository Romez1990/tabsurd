import { describe, expect, it } from 'vitest';
import { SAVING_IDLE, type SavingEvent, type SavingState, savingBusy, savingReducer } from './saving-guard';

const start: SavingEvent = { type: 'start' };
const ok = (key: string): SavingEvent => ({ type: 'settle', key, failed: false });
const fail = (key: string): SavingEvent => ({ type: 'settle', key, failed: true });
const run = (...events: SavingEvent[]): SavingState => events.reduce(savingReducer, SAVING_IDLE);

describe('savingReducer', () => {
  it('goes saving on start and stays saving while others are pending', () => {
    expect(run(start)).toEqual({ phase: 'saving', pending: 1, failed: [] });
    expect(run(start, start, ok('a'))).toEqual({ phase: 'saving', pending: 1, failed: [] });
  });

  it('shows saved and then idle on grace only when nothing is pending', () => {
    expect(run(start, ok('a'))).toEqual({ phase: 'saved', pending: 0, failed: [] });
    expect(run(start, ok('a'), { type: 'grace' })).toEqual(SAVING_IDLE);
    expect(run(start, { type: 'grace' })).toEqual({ phase: 'saving', pending: 1, failed: [] });
  });

  it('keeps the failed mark when another key saves after the failure', () => {
    expect(run(start, start, fail('a'), ok('b'))).toEqual({ phase: 'failed', pending: 0, failed: ['a'] });
  });

  it('keeps the failed mark while a retry of it is in flight', () => {
    expect(run(start, fail('a'), start)).toEqual({ phase: 'failed', pending: 1, failed: ['a'] });
  });

  it('clears the failed mark only when every failed key is saved', () => {
    const twoFailed = [start, start, fail('a'), fail('b')];
    expect(run(...twoFailed, start, ok('a')).phase).toBe('failed');
    expect(run(...twoFailed, start, ok('a'), start, ok('b'))).toEqual({ phase: 'saved', pending: 0, failed: [] });
  });

  it('busy means warning before closing: saving or failed, not saved', () => {
    expect(savingBusy(SAVING_IDLE)).toBe(false);
    expect(savingBusy(run(start, ok('a')))).toBe(false);
    expect(savingBusy(run(start))).toBe(true);
    expect(savingBusy(run(start, fail('a')))).toBe(true);
  });
});
