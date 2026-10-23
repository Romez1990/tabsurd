import type { SavedItem, SavedTab } from './types';

/** How long the trash keeps a record (docs/extension/pages/trash.md). */
export const TRASH_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function isLiveTab(tab: SavedTab): boolean {
  return tab.deletedAt === undefined;
}

/** The tabs of the record that are not in the trash. */
export function liveTabs(item: SavedItem): SavedTab[] {
  return item.window.tabs.filter(isLiveTab);
}

/**
 * Tab `index` goes to the trash and keeps its place; the last live tab takes the whole record with it, the tab itself is
 * left unmarked so that restoring the record brings it back (docs/extension/pages/trash.md).
 */
export function trashSavedTab(item: SavedItem, index: number, now: number): SavedItem {
  if (liveTabs(item).length <= 1) return trashSaved(item, now);
  return withTab(item, index, (tab) => ({ ...tab, deletedAt: now }));
}

export function restoreSavedTab(item: SavedItem, index: number): SavedItem {
  return withTab(item, index, ({ deletedAt: _, ...tab }) => tab);
}

export function trashSaved(item: SavedItem, now: number): SavedItem {
  return { ...item, deletedAt: now };
}

export function restoreSaved(item: SavedItem): SavedItem {
  const { deletedAt: _, ...live } = item;
  return live;
}

/** Without the tabs older than `TRASH_DAYS` in the trash; `undefined` if the record itself is that old. */
export function purgeSaved(item: SavedItem, now: number): SavedItem | undefined {
  if (isExpired(item.deletedAt, now)) return undefined;
  if (!item.window.tabs.some((t) => isExpired(t.deletedAt, now))) return item;
  return { ...item, window: { ...item.window, tabs: item.window.tabs.filter((t) => !isExpired(t.deletedAt, now)) } };
}

function isExpired(deletedAt: number | undefined, now: number): boolean {
  return deletedAt !== undefined && now - deletedAt >= TRASH_DAYS * DAY_MS;
}

function withTab(item: SavedItem, index: number, change: (tab: SavedTab) => SavedTab): SavedItem {
  const tabs = item.window.tabs.map((tab, i) => (i === index ? change(tab) : tab));
  return { ...item, window: { ...item.window, tabs } };
}
