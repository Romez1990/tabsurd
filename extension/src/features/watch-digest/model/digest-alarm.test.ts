import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { checkDigests } from './digest-alarm';

vi.mock('@/shared/config', () => ({ getSettings: async () => ({ localServiceKey: 'key' }) }));

describe('checkDigests', () => {
  afterEach(() => fakeBrowser.reset());

  it('only remembers at the first look, then tells a week once it is ready', async () => {
    const create = vi.spyOn(fakeBrowser.notifications, 'create').mockResolvedValue(undefined as never);
    await checkDigests(new Date(2026, 9, 27, 12)); // Tuesday
    expect(create).not.toHaveBeenCalled();
    await checkDigests(new Date(2026, 9, 28, 5)); // Wednesday before 6:00: the week is not over
    expect(create).not.toHaveBeenCalled();
    await checkDigests(new Date(2026, 9, 28, 7));
    await checkDigests(new Date(2026, 9, 28, 8));
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toBe('watchDigest:week');
  });

  it('tells a month missed while Chrome was closed at the next look', async () => {
    const create = vi.spyOn(fakeBrowser.notifications, 'create').mockResolvedValue(undefined as never);
    await checkDigests(new Date(2026, 9, 30, 12));
    await checkDigests(new Date(2026, 10, 3, 12));
    expect(create.mock.calls.map((call) => call[0])).toEqual(['watchDigest:month']);
  });
});
