import { expect, it, vi } from 'vitest';
import { createCommands } from './commands';

it('retains pending state and errors across branch unmounts and releases the lock after failure', async () => {
  const commands = createCommands();
  const key = 'play:D:/sample.mp4';
  let fail: () => void = () => {};
  const action = vi.fn(
    () =>
      new Promise<void>((_, reject) => {
        fail = () => reject(new Error('failed'));
      }),
  );
  const unsubscribe = commands.subscribe(vi.fn());
  const first = commands.run(key, action);
  unsubscribe();
  expect(commands.get(key).pending).toBe(true);
  await commands.run(key, action);
  const other = createCommands();
  const concurrent = other.run(key, action);
  expect(action).toHaveBeenCalledTimes(1);
  await commands.run('show:D:/sample.mp4', async () => {});
  fail();
  await Promise.all([first, concurrent]);
  expect(commands.get(key).error).toContain('failed');
  expect(createCommands().get(key).error).toBe('');
  await commands.run(key, async () => {});
  expect(commands.get(key)).toEqual({ pending: false, slow: false, error: '' });
});
