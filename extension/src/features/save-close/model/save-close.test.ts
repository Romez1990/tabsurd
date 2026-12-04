import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markClosingByExtension } from '@/entities/closed-tab';
import { addSaved } from '@/entities/saved';
import { type Browser, browser } from '@/shared/browser';
import { getPopupCheckScope, getPopupSaveTarget, saveAndClosePopupTabs } from './save-close';

const { getWindow } = vi.hoisted(() => ({ getWindow: vi.fn<() => Promise<Browser.windows.Window>>() }));

vi.mock('@/entities/closed-tab', () => ({ markClosingByExtension: vi.fn() }));
vi.mock('@/entities/saved', () => ({ addSaved: vi.fn() }));
vi.mock('@/entities/window', () => ({
  getWindowUids: vi.fn(async () => new Map([[1, 'window-1']])),
  newWindowUid: vi.fn(),
}));
vi.mock('@/shared/browser', () => ({
  browser: {
    windows: { get: getWindow },
    tabs: { remove: vi.fn() },
  },
}));

function makeTab(index: number, highlighted = false): Browser.tabs.Tab {
  return {
    active: index === 1,
    highlighted,
    id: index + 10,
    index,
    windowId: 1,
    groupId: -1,
    pinned: false,
    incognito: false,
    frozen: false,
    selected: highlighted,
    discarded: false,
    autoDiscardable: true,
    lastAccessed: 0,
    title: `Tab ${index}`,
    url: `https://example.com/${index}`,
  };
}

describe('getPopupSaveTarget', () => {
  it('uses only the highlighted tabs in Chrome order for a multi-selection', () => {
    const target = getPopupSaveTarget([makeTab(2, true), makeTab(0), makeTab(1, true)]);
    expect(target?.tabs.map((tab) => tab.index)).toEqual([1, 2]);
    expect(target?.hasSelection).toBe(true);
    expect(target?.defaultTitle).toBe('Tab 1');
  });

  it('uses the entire window when only the active tab is highlighted', () => {
    const target = getPopupSaveTarget([makeTab(1, true), makeTab(0)]);
    expect(target?.tabs.map((tab) => tab.index)).toEqual([0, 1]);
    expect(target?.hasSelection).toBe(false);
    expect(target?.defaultTitle).toBe('Tab 0');
  });

  it('falls back to the first tab URL when its title is empty', () => {
    const target = getPopupSaveTarget([{ ...makeTab(0), title: '' }]);
    expect(target?.defaultTitle).toBe('https://example.com/0');
  });
});

describe('getPopupCheckScope', () => {
  it('checks just the active tab until the whole window is requested', () => {
    const target = getPopupSaveTarget([makeTab(0), makeTab(1, true), makeTab(2)])!;
    const initial = getPopupCheckScope(target, false);
    expect(initial.canSave).toBe(false);
    expect(initial.tabs.map((tab) => tab.index)).toEqual([1]);

    const expanded = getPopupCheckScope(target, true);
    expect(expanded.canSave).toBe(true);
    expect(expanded.tabs.map((tab) => tab.index)).toEqual([0, 1, 2]);
    expect(expanded.tabs[1]).toBe(initial.tabs[0]);
  });

  it('immediately checks and permits saving only the selected tabs', () => {
    const target = getPopupSaveTarget([makeTab(0), makeTab(1, true), makeTab(2, true)])!;
    const scope = getPopupCheckScope(target, false);
    expect(scope.canSave).toBe(true);
    expect(scope.tabs.map((tab) => tab.index)).toEqual([1, 2]);
  });
});

describe('saveAndClosePopupTabs', () => {
  const tabs = [makeTab(0), makeTab(1, true), makeTab(2, true)];
  const target = getPopupSaveTarget(tabs)!;

  beforeEach(() => {
    vi.clearAllMocks();
    getWindow.mockResolvedValue({ focused: true, incognito: false, alwaysOnTop: false, tabs });
  });

  it.each([
    ['My group', 'My group'],
    ['', 'Tab 1'],
  ])('saves one group for name %j and closes only its tabs', async (name, title) => {
    const item = await saveAndClosePopupTabs(target, name);
    expect(item).toMatchObject({ kind: 'group', title });
    expect(item.window.groups).toEqual([{ title, color: '', collapsed: false }]);
    expect(item.window.tabs.map((tab) => tab.title)).toEqual(['Tab 1', 'Tab 2']);
    expect(addSaved).toHaveBeenCalledExactlyOnceWith(item);
    expect(markClosingByExtension).toHaveBeenCalledWith([11, 12]);
    expect(browser.tabs.remove).toHaveBeenCalledExactlyOnceWith([11, 12]);
  });

  it('passes the chosen folder to the repository', async () => {
    const item = await saveAndClosePopupTabs(target, '', 'travel');
    expect(addSaved).toHaveBeenCalledExactlyOnceWith(item, 'travel');
  });

  it('leaves the tabs open when writing the record fails', async () => {
    const error = new Error('Write failed');
    vi.mocked(addSaved).mockRejectedValueOnce(error);
    await expect(saveAndClosePopupTabs(target, '')).rejects.toBe(error);
    expect(markClosingByExtension).not.toHaveBeenCalled();
    expect(browser.tabs.remove).not.toHaveBeenCalled();
  });

  it('does not save or close tabs when the selection has changed', async () => {
    getWindow.mockResolvedValueOnce({
      focused: true,
      incognito: false,
      alwaysOnTop: false,
      tabs: [makeTab(0), makeTab(1, true)],
    });
    await expect(saveAndClosePopupTabs(target, '')).rejects.toThrow('Вкладки изменились');
    expect(addSaved).not.toHaveBeenCalled();
    expect(browser.tabs.remove).not.toHaveBeenCalled();
  });
});
