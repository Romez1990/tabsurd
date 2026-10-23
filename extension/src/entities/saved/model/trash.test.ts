import { describe, expect, it } from 'vitest';
import { liveTabs, purgeSaved, restoreSaved, restoreSavedTab, TRASH_DAYS, trashSaved, trashSavedTab } from './trash';
import type { SavedItem } from './types';

const DAY = 24 * 60 * 60 * 1000;

const item = (urls: string[]): SavedItem => ({
  id: 'x',
  kind: 'group',
  title: '',
  savedAt: 0,
  reason: 'manual',
  window: {
    uid: '',
    focused: false,
    state: 'normal',
    groups: [],
    tabs: urls.map((url) => ({ url, title: '', pinned: false, active: false, group: -1 })),
  },
});

describe('the trash of saved records', () => {
  it('marks a tab and keeps its place, restoring clears the mark', () => {
    const marked = trashSavedTab(item(['a', 'b']), 0, 5);
    expect(marked.window.tabs.map((t) => t.url)).toEqual(['a', 'b']);
    expect(liveTabs(marked).map((t) => t.url)).toEqual(['b']);
    expect(liveTabs(restoreSavedTab(marked, 0)).map((t) => t.url)).toEqual(['a', 'b']);
  });

  it('takes the record, not the tab, when the last live tab goes', () => {
    const one = trashSavedTab(item(['a']), 0, 5);
    expect(one.deletedAt).toBe(5);
    expect(liveTabs(one)).toHaveLength(1);
    const two = trashSavedTab(trashSavedTab(item(['a', 'b']), 0, 5), 1, 6);
    expect(two.deletedAt).toBe(6);
    expect(liveTabs(two).map((t) => t.url)).toEqual(['b']);
    expect(restoreSaved(two).deletedAt).toBeUndefined();
  });

  it('purges what is older than the term', () => {
    const now = TRASH_DAYS * DAY + 10;
    expect(purgeSaved(trashSaved(item(['a']), 0), now)).toBeUndefined();
    expect(purgeSaved(trashSaved(item(['a']), 11), now)?.deletedAt).toBe(11);
    const old = trashSavedTab(item(['a', 'b']), 0, 0);
    expect(purgeSaved(old, now)?.window.tabs.map((t) => t.url)).toEqual(['b']);
  });
});
