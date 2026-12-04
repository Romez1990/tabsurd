import { liveQuery } from 'dexie';
import { browser } from '@/shared/browser';
import { db } from '@/shared/db';
import { folderTrail } from '../model/folders';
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
import { ensureFolderPath, requireFolder } from './folder-repository';

export async function addSaved(item: SavedItem, destination?: string): Promise<void> {
  await db.transaction('rw', db.saved, db.savedFolders, async () => {
    const current = await getSaved(item.id);
    if (destination !== undefined) await requireFolder(destination);
    await db.saved.put({
      ...item,
      folderId: destination === undefined ? current?.folderId : destination || undefined,
      folderPath: current?.folderPath,
    });
  });
}

/** Export selected live records with portable paths (settings.md, section 8). */
export function exportSaved(ids: ReadonlySet<string>): Promise<SavedItem[]> {
  return db.transaction('r', db.saved, db.savedFolders, async () => {
    const folders = await db.savedFolders.toArray();
    return (await listSaved())
      .filter((item) => ids.has(item.id))
      .map(({ folderId, ...item }) => ({
        ...item,
        folderPath: folderId ? folderTrail(folders, folderId).map((folder) => folder.name) : undefined,
      }));
  });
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
  return db.transaction('rw', db.saved, db.savedFolders, async () => {
    const existing = await findExistingSavedIds(items.map((i) => i.id));
    const fresh = items.filter((i, n) => !existing.has(i.id) && items.findIndex((x) => x.id === i.id) === n);
    for (const { folderPath, ...item } of fresh) {
      const folderId = await ensureFolderPath(folderPath ?? []);
      await db.saved.add({ ...item, folderId: folderId || undefined });
    }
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
  await db.transaction('rw', db.saved, db.savedFolders, async () => {
    const item = await getSaved(id);
    if (item && item.deletedAt === undefined) await writeTrashedRecord(trashSaved(item, now));
  });
}

/**
 * Tab `index` of record `id` goes to the trash (the record does, if it is the last live tab); returns how to take it
 * back, or `null` if there is no such tab.
 */
export async function trashSavedTabAt(id: string, index: number, now: number): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.saved, db.savedFolders, async () => {
    const item = await getSaved(id);
    if (!item?.window.tabs[index] || !isLiveTab(item.window.tabs[index])) return null;
    const takesRecord = liveTabs(item).length <= 1;
    const removed = trashSavedTab(item, index, now);
    if (takesRecord) await writeTrashedRecord(removed);
    else await db.saved.put({ ...removed });
    return () => (takesRecord ? restoreSavedItem(id) : restoreSavedTabAt(id, index));
  });
}

export async function restoreSavedItem(id: string): Promise<void> {
  await db.transaction('rw', db.saved, db.savedFolders, async () => {
    const item = await getSaved(id);
    if (!item || item.deletedAt === undefined) return;
    const { folderPath, ...restored } = restoreSaved(item);
    const folderId =
      item.folderId && (await db.savedFolders.get(item.folderId))
        ? item.folderId
        : await ensureFolderPath(folderPath ?? []);
    await db.saved.put({ ...restored, folderId: folderId || undefined });
  });
}

async function writeTrashedRecord(item: SavedItem): Promise<void> {
  const folderPath = item.folderId
    ? folderTrail(await db.savedFolders.toArray(), item.folderId).map((folder) => folder.name)
    : undefined;
  await db.saved.put({ ...item, folderPath });
}

async function restoreSavedTabAt(id: string, index: number): Promise<void> {
  await db.transaction('rw', db.saved, async () => {
    const item = await getSaved(id);
    if (item && item.deletedAt === undefined) await db.saved.put({ ...restoreSavedTab(item, index) });
  });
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
