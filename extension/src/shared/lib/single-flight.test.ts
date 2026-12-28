import { expect, it, vi } from 'vitest';
import { singleFlight } from './single-flight';

it('shares only matching commands and releases them on failure and success', async () => {
  const send = vi.fn(async (_id: number, _action: string) => {});
  send.mockRejectedValueOnce(new Error('offline'));
  const run = singleFlight(send);
  const first = run(1, 'pause');
  expect(run(1, 'pause')).toBe(first);
  await Promise.all([run(2, 'pause'), run(1, 'show'), expect(first).rejects.toThrow('offline')]);
  await run(1, 'pause');
  await run(1, 'pause');
  expect(send).toHaveBeenCalledTimes(5);
});
