import { expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { seekWhenAsked } from './watch-page';

it('does not start seeking when the background replies after tracking stops', async () => {
  let reply: (answer: { seconds: number }) => void = () => undefined;
  const response = new Promise<{ seconds: number }>((resolve) => {
    reply = resolve;
  });
  const send = vi.spyOn(browser.runtime, 'sendMessage').mockImplementation(() => response);
  const schedule = vi.spyOn(globalThis, 'setInterval');
  try {
    const stop = seekWhenAsked();
    stop();
    reply({ seconds: 30 });
    await response;
    await Promise.resolve();
    expect(schedule).not.toHaveBeenCalled();
  } finally {
    send.mockRestore();
    schedule.mockRestore();
  }
});
