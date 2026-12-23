import { expect, it, vi } from 'vitest';
import { nextTabPosition, openNextTab } from './tab-opening';

const tabs = vi.hoisted(() => ({ query: vi.fn(), create: vi.fn() }));
vi.mock('wxt/browser', () => ({ browser: { tabs } }));

it.each([true, false])('opens immediately after the active tab with active=%s', async (active) => {
  tabs.query.mockResolvedValueOnce([{ windowId: 7, index: 2 }]);
  const url = 'https://example.org/video';
  await openNextTab({ url, active });
  expect(tabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
  expect(tabs.create).toHaveBeenCalledWith({ url, active, windowId: 7, index: 3 });
});

it('uses the destination window for restored tabs', async () => {
  tabs.query.mockResolvedValueOnce([{ windowId: 8, index: 0 }]);
  expect(await nextTabPosition(8)).toEqual({ windowId: 8, index: 1 });
  expect(tabs.query).toHaveBeenCalledWith({ active: true, windowId: 8 });
});
