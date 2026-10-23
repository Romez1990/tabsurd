import { beforeEach, describe, expect, it, vi } from 'vitest';

const purgeSavedTrash = vi.fn(async (_now: number) => 0);
vi.mock('@/entities/saved', () => ({ purgeSavedTrash }));
vi.mock('@/shared/browser', () => ({ browser: { alarms: { get: vi.fn(), create: vi.fn() } } }));

describe('cleanTrash', () => {
  beforeEach(() => purgeSavedTrash.mockClear());

  it('purges the saved trash as of the given time', async () => {
    const { cleanTrash } = await import('./trash-cleanup');
    await cleanTrash(123);
    expect(purgeSavedTrash).toHaveBeenCalledWith(123);
  });
});
