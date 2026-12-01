import { liveQuery } from 'dexie';
import { browser } from '@/shared/browser';
import { db } from '@/shared/db';
import { findMatches, type SavedMatch } from '../model/match-url';
import {
  isLiveTab,
  liveTabs,
  purgeSaved,
  restoreSaved,
  restoreSavedTab,
  trashSaved,
  trashSavedTab,
} from '../model/trash';
import type { SavedItem } from '../model/types';

export async function addSaved(item: SavedItem): Promise<void> {
  await db.saved.put({ ...item });
}

/** The record as stored, also one in the trash. */
export async function getSaved(id: string): Promise<SavedItem | undefined> {
  return (await db.saved.get(id)) as SavedItem | undefined;
}

/** Deletes for good; a record the user removes goes to the trash (`trashSavedItem`). */
export async function deleteSaved(id: string): Promise<void> {
  await db.saved.delete(id);
}

/** Search by name, tab titles and addresses, case-insensitive. */
export function matchesQuery(item: SavedItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (item.title.toLowerCase().includes(q)) return true;
  return item.window.tabs.some(
    (t) => isLiveTab(t) && (t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q)),
  );
}

/** Adds the records that are not there yet (by record id). */
export async function importSaved(items: readonly SavedItem[]): Promise<{ added: number; skipped: number }> {
  return db.transaction('rw', db.saved, async () => {
    const existing = await findExistingSavedIds(items.map((i) => i.id));
    const fresh = items.filter((i, n) => !existing.has(i.id) && items.findIndex((x) => x.id === i.id) === n);
    await db.saved.bulkAdd(fresh.map((i) => ({ ...i })));
    return { added: fresh.length, skipped: items.length - fresh.length };
  });
}

/** Ids of these records that are already in the database, in the trash too. */
export async function findExistingSavedIds(ids: readonly string[]): Promise<Set<string>> {
  return new Set((await db.saved.bulkGet([...ids])).flatMap((r) => (r ? [r.id] : [])));
}

/** Saved windows and groups that have a tab with this address. */
export async function findSavedByUrl(url: string): Promise<SavedMatch[]> {
  return findMatches(await listSaved(), url);
}

/** Saved records, newest first, as they change in the database; returns the unsubscribe function. */
export function watchSaved(onItems: (items: SavedItem[]) => void): () => void {
  const subscription = liveQuery(listSaved).subscribe({ next: onItems, error: () => {} });
  return () => subscription.unsubscribe();
}

/** The records that are not in the trash, the newest first; their tabs in the trash are still there (`isLiveTab`). */
export async function listSaved(): Promise<SavedItem[]> {
  return (await listAllSaved()).filter((i) => i.deletedAt === undefined);
}

/** Records in the trash and live records with tabs in the trash: what the "Trash" page shows. */
export async function listTrashedSaved(): Promise<SavedItem[]> {
  return (await listAllSaved()).filter((i) => i.deletedAt !== undefined || i.window.tabs.some((t) => !isLiveTab(t)));
}

/** A removed record goes to the trash; `now` is the time of removal. */
export async function trashSavedItem(id: string, now: number): Promise<void> {
  const item = await getSaved(id);
  if (item) await addSaved(trashSaved(item, now));
}

/**
 * Tab `index` of record `id` goes to the trash (the record does, if it is the last live tab); returns how to take it
 * back, or `null` if there is no such tab.
 */
export async function trashSavedTabAt(id: string, index: number, now: number): Promise<(() => Promise<void>) | null> {
  const item = await getSaved(id);
  if (!item?.window.tabs[index] || !isLiveTab(item.window.tabs[index])) return null;
  const takesRecord = liveTabs(item).length <= 1;
  await addSaved(trashSavedTab(item, index, now));
  return async () => {
    const current = await getSaved(id);
    if (current) await addSaved(takesRecord ? restoreSaved(current) : restoreSavedTab(current, index));
  };
}

export async function restoreSavedItem(id: string): Promise<void> {
  const item = await getSaved(id);
  if (item) await addSaved(restoreSaved(item));
}

/** Cleans the trash of everything older than its term (docs/extension/pages/trash.md); returns how many records changed. */
export async function purgeSavedTrash(now: number): Promise<number> {
  let changed = 0;
  await db.transaction('rw', db.saved, async () => {
    for (const item of await listAllSaved()) {
      const kept = purgeSaved(item, now);
      if (kept === item) continue;
      changed++;
      if (kept) await db.saved.put({ ...kept });
      else await db.saved.delete(item.id);
    }
  });
  return changed;
}

/** Address of the "Saved" page with record `id` expanded and the tab with address `tabUrl` highlighted. */
export function savedItemPageUrl(id: string, tabUrl?: string, occurrence?: number): string {
  const tab = tabUrl ? `/${encodeURIComponent(tabUrl)}${occurrence === undefined ? '' : `/${occurrence}`}` : '';
  return `${browser.runtime.getURL('/app.html')}#saved/${encodeURIComponent(id)}${tab}`;
}

async function listAllSaved(): Promise<SavedItem[]> {
  return (await db.saved.orderBy('savedAt').reverse().toArray()) as unknown as SavedItem[];
}
