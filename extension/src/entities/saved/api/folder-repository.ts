import { liveQuery } from 'dexie';
import { db } from '@/shared/db';
import { folderTrail, ROOT_FOLDER_ID, type SavedFolder } from '../model/folders';

class SavedFolderError extends Error {}

/** Watch the local tree (saved.md, section 2). */
export function watchSavedFolders(onFolders: (folders: SavedFolder[]) => void, onError: (error: unknown) => void) {
  const subscription = liveQuery(() => db.savedFolders.toArray()).subscribe({ next: onFolders, error: onError });
  return () => subscription.unsubscribe();
}

/** Create or rename a folder (saved.md, section 2). */
export async function saveFolder(parentId: string, input: string, id?: string): Promise<void> {
  const name = input.trim();
  if (!name) throw new SavedFolderError('Введите название папки');
  await db.transaction('rw', db.savedFolders, async () => {
    const folder = id === undefined ? undefined : await db.savedFolders.get(id);
    if (id !== undefined && !folder) throw new SavedFolderError('Папка не найдена');
    const parent = folder?.parentId ?? parentId;
    await requireFolder(parent);
    await requireUniqueName(parent, name, id);
    await db.savedFolders.put({ id: id ?? crypto.randomUUID(), parentId: parent, name });
  });
}

/** Reparent a folder together with its subtree (saved.md, section 2). */
export async function moveFolder(id: string, parentId: string): Promise<void> {
  await db.transaction('rw', db.savedFolders, async () => {
    const folder = await db.savedFolders.get(id);
    if (!folder) throw new SavedFolderError('Папка не найдена');
    await requireFolder(parentId);
    if (folder.parentId === parentId) return;
    if (folderTrail(await db.savedFolders.toArray(), parentId).some((ancestor) => ancestor.id === id)) {
      throw new SavedFolderError('Нельзя перенести папку в себя или в её подпапку');
    }
    await requireUniqueName(parentId, folder.name, id);
    await db.savedFolders.update(id, { parentId });
  });
}

/** Delete an empty folder (saved.md, section 2). */
export async function deleteFolder(id: string): Promise<void> {
  await db.transaction('rw', db.savedFolders, db.saved, async () => {
    if (
      !id ||
      (await db.savedFolders.where('parentId').equals(id).count()) ||
      (await db.saved.filter((item) => item.folderId === id && item.deletedAt === undefined).first())
    ) {
      throw new SavedFolderError('Удалить можно только пустую папку');
    }
    await db.savedFolders.delete(id);
  });
}

/** Move a live record without rewriting its tabs (saved.md, section 2). */
export async function moveSavedItem(id: string, folderId: string): Promise<void> {
  await db.transaction('rw', db.savedFolders, db.saved, async () => {
    await requireFolder(folderId);
    const item = await db.saved.get(id);
    if (!item || item.deletedAt !== undefined) throw new SavedFolderError('Запись не найдена');
    await db.saved.update(id, { folderId: folderId || undefined });
  });
}

/** Verify the destination inside the write transaction (saved.md, section 2). */
export async function requireFolder(id: string): Promise<void> {
  if (id && !(await db.savedFolders.get(id))) throw new SavedFolderError('Папка не найдена');
}

/** Resolve a portable path inside the import or restore transaction (settings.md and trash.md). */
export async function ensureFolderPath(path: readonly string[]): Promise<string> {
  let parentId = ROOT_FOLDER_ID;
  for (const name of path) {
    const existing = await siblingNamed(parentId, name);
    if (existing) {
      parentId = existing.id;
      continue;
    }
    const id = crypto.randomUUID();
    await db.savedFolders.add({ id, parentId, name });
    parentId = id;
  }
  return parentId;
}

async function requireUniqueName(parentId: string, name: string, id?: string) {
  const existing = await siblingNamed(parentId, name);
  if (existing && existing.id !== id) throw new SavedFolderError('В этой папке уже есть подпапка с таким названием');
}

function siblingNamed(parentId: string, name: string) {
  return db.savedFolders
    .where('parentId')
    .equals(parentId)
    .filter((folder) => folder.name === name)
    .first();
}
