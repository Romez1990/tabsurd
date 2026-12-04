import { markClosingByExtension } from '@/entities/closed-tab';
import { addSaved, type SavedItem } from '@/entities/saved';
import { tabUrl, toSnapshotWindow } from '@/entities/snapshot';
import { getWindowUids, newWindowUid } from '@/entities/window';
import { type Browser, browser } from '@/shared/browser';

type PopupSaveTarget = NonNullable<ReturnType<typeof getPopupSaveTarget>>;

/** Resolve the tabs and default title for the popup form (docs/extension/pages/popup.md). */
export function getPopupSaveTarget(tabs: readonly Browser.tabs.Tab[]) {
  const highlighted = tabs.filter((tab) => tab.highlighted);
  const hasSelection = highlighted.length > 1;
  const ordered = [...(hasSelection ? highlighted : tabs)].sort((a, b) => a.index - b.index);
  const first = ordered[0];
  if (!first) return null;
  return { tabs: ordered, hasSelection, defaultTitle: first.title || tabUrl(first) || 'Окно' };
}

/** Resolve the tabs to check and whether saving is available (docs/extension/pages/popup.md). */
export function getPopupCheckScope(target: PopupSaveTarget, requested: boolean) {
  const canSave = target.hasSelection || requested;
  return { canSave, tabs: canSave ? target.tabs : target.tabs.filter((tab) => tab.active) };
}

/** Read the popup's current window (docs/extension/pages/popup.md). */
export async function loadPopupSaveTarget() {
  return getPopupSaveTarget(await browser.tabs.query({ currentWindow: true }));
}

class PopupSaveTargetError extends Error {}

/** The record was saved, so retrying the form would create a duplicate. */
export class PopupTabsCloseError extends Error {}

/** Save the popup target as a single group, then close its tabs (docs/extension/pages/popup.md). */
export async function saveAndClosePopupTabs(
  target: PopupSaveTarget,
  name: string,
  folderId?: string,
): Promise<SavedItem> {
  const windowId = target.tabs[0]?.windowId;
  const ids = target.tabs.flatMap((tab) => (tab.id === undefined ? [] : [tab.id]));
  if (windowId === undefined || ids.length !== target.tabs.length) {
    throw new PopupSaveTargetError('Не удалось определить вкладки для сохранения');
  }
  const [window, uids] = await Promise.all([browser.windows.get(windowId, { populate: true }), getWindowUids()]);
  const current = getPopupSaveTarget(window.tabs ?? []);
  if (
    !current ||
    current.hasSelection !== target.hasSelection ||
    current.tabs.length !== ids.length ||
    current.tabs.some((tab, index) => tab.id !== ids[index] || tabUrl(tab) !== tabUrl(target.tabs[index]!))
  ) {
    throw new PopupSaveTargetError('Вкладки изменились. Откройте popup заново');
  }
  const title = name.trim() || target.defaultTitle;
  const snapshot = toSnapshotWindow(window, current.tabs, uids.get(windowId) ?? newWindowUid(), new Map());
  snapshot.groups = [{ title, color: '', collapsed: false }];
  for (const tab of snapshot.tabs) tab.group = 0;
  const item: SavedItem = {
    id: crypto.randomUUID(),
    kind: 'group',
    title,
    savedAt: Date.now(),
    reason: 'manual',
    window: snapshot,
  };
  await (folderId ? addSaved(item, folderId) : addSaved(item));
  try {
    await markClosingByExtension(ids);
    await browser.tabs.remove(ids);
  } catch (cause) {
    throw new PopupTabsCloseError('Группа сохранена, но Chrome не смог закрыть все её вкладки', { cause });
  }
  return item;
}

/** Save and close a window (docs/extension/pages/saved.md, section 1). */
export async function saveAndCloseWindow(windowId: number, reason: SavedItem['reason'] = 'manual'): Promise<SavedItem> {
  const [window, groups, uids] = await Promise.all([
    browser.windows.get(windowId, { populate: true }),
    browser.tabGroups.query({ windowId }),
    getWindowUids(),
  ]);
  const snapshot = toSnapshotWindow(
    window,
    window.tabs ?? [],
    uids.get(windowId) ?? newWindowUid(),
    new Map(groups.map((g) => [g.id, g])),
  );
  const first = snapshot.tabs[0];
  const item: SavedItem = {
    id: crypto.randomUUID(),
    kind: 'window',
    title: first?.title || first?.url || 'Окно',
    savedAt: Date.now(),
    reason,
    window: snapshot,
  };
  await addSaved(item);
  await browser.windows.remove(windowId);
  return item;
}

/** Save and close a tab group. If nothing else is left in the window, the window closes with it. */
export async function saveAndCloseGroup(groupId: number, reason: SavedItem['reason'] = 'manual'): Promise<SavedItem> {
  const group = await browser.tabGroups.get(groupId);
  const [window, tabs, uids] = await Promise.all([
    browser.windows.get(group.windowId),
    browser.tabs.query({ groupId }),
    getWindowUids(),
  ]);
  const snapshot = toSnapshotWindow(
    window,
    tabs,
    uids.get(group.windowId) ?? newWindowUid(),
    new Map([[group.id, group]]),
  );
  const item: SavedItem = {
    id: crypto.randomUUID(),
    kind: 'group',
    title: group.title || snapshot.tabs[0]?.title || 'Группа',
    savedAt: Date.now(),
    reason,
    window: snapshot,
  };
  await addSaved(item);
  const ids = tabs.flatMap((t) => (t.id === undefined ? [] : [t.id]));
  await markClosingByExtension(ids);
  await browser.tabs.remove(ids);
  return item;
}
