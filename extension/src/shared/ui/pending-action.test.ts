import { afterEach, expect, it, vi } from 'vitest';
import { pendingAction } from './pending-action';

afterEach(() => {
  vi.useRealTimers();
});

it.each(['success', 'cancel', 'error'])('blocks repeats until %s and delays feedback', async (outcome) => {
  vi.useFakeTimers();
  const update = vi.fn();
  const run = pendingAction(update);
  const { promise, resolve, reject } = Promise.withResolvers<string | null>();
  const action = vi.fn(() => promise);
  const task = run(action);
  await run(action);
  expect(action).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(199);
  expect(update.mock.calls).toEqual([['pending']]);
  vi.advanceTimersByTime(1);
  expect(update).toHaveBeenLastCalledWith('slow');
  if (outcome === 'error') {
    reject(new Error('offline'));
    await expect(task).rejects.toThrow('offline');
  } else {
    resolve(outcome === 'cancel' ? null : 'folder');
    await task;
  }
  expect(update).toHaveBeenLastCalledWith('idle');
  update.mockClear();
  await run(() => Promise.resolve());
  vi.advanceTimersByTime(500);
  expect(update.mock.calls).toEqual([['pending'], ['idle']]);
  update.mockClear();
  await run(() => undefined);
  expect(update).not.toHaveBeenCalled();
});
