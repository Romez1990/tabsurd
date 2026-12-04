import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/shared/db';
import type { SavedFolder } from '../model/folders';
import type { SavedItem } from '../model/types';
import { deleteFolder, moveFolder, moveSavedItem, saveFolder } from './folder-repository';
import { addSaved, exportSaved, getSaved, importSaved, restoreSavedItem, trashSavedItem } from './saved-repository';

const { records, folders } = vi.hoisted(() => ({
  records: new Map<string, SavedItem>(),
  folders: new Map<string, SavedFolder>(),
}));

vi.mock('@/shared/db', () => ({
  db: {
    transaction: (...args: unknown[]) => (args.at(-1) as () => unknown)(),
    saved: {
      get: (id: string) => records.get(id),
      put: (item: SavedItem) => records.set(item.id, item),
      add: (item: SavedItem) => records.set(item.id, item),
      bulkGet: (ids: string[]) => ids.map((id) => records.get(id)),
      filter: (predicate: (item: SavedItem) => boolean) => ({ first: () => [...records.values()].find(predicate) }),
      orderBy: () => ({ reverse: () => ({ toArray: () => [...records.values()] }) }),
      update: (id: string, data: Partial<SavedItem>) => Object.assign(records.get(id)!, data),
    },
    savedFolders: {
      get: (id: string) => folders.get(id),
      put: (folder: SavedFolder) => folders.set(folder.id, folder),
      add: (folder: SavedFolder) => folders.set(folder.id, folder),
      delete: (id: string) => folders.delete(id),
      toArray: () => [...folders.values()],
      where: () => ({
        equals: (parentId: string) => {
          const children = [...folders.values()].filter((folder) => folder.parentId === parentId);
          return {
            count: () => children.length,
            filter: (predicate: (folder: SavedFolder) => boolean) => ({ first: () => children.find(predicate) }),
          };
        },
      }),
    },
  },
}));

const item: SavedItem = {
  id: 'group',
  kind: 'group',
  title: 'Saved',
  savedAt: 1,
  reason: 'manual',
  window: { uid: 'window', focused: false, state: 'normal', groups: [], tabs: [] },
};

beforeEach(() => {
  records.clear();
  folders.clear();
});

describe('saved folder persistence', () => {
  it('exports selected records with their paths and creates only necessary folders on import', async () => {
    await importSaved([
      { ...item, folderPath: ['Travel', 'Ideas'] },
      { ...item, id: 'root' },
    ]);
    await saveFolder('', 'Empty');
    const exported = await exportSaved(new Set(['group']));
    expect(exported).toEqual([{ ...item, folderPath: ['Travel', 'Ideas'] }]);

    records.clear();
    folders.clear();
    await importSaved(exported);
    expect([...folders.values()].map((folder) => folder.name)).toEqual(['Travel', 'Ideas']);
  });

  it('recreates a deleted branch when restoring a record', async () => {
    await importSaved([{ ...item, folderPath: ['Travel', 'Ideas'] }]);
    const [parent, child] = await db.savedFolders.toArray();
    await trashSavedItem(item.id, 100);
    await deleteFolder(child!.id);
    await deleteFolder(parent!.id);

    await restoreSavedItem(item.id);
    const restored = await getSaved(item.id);
    expect(restored?.deletedAt).toBeUndefined();
    expect(restored?.folderId).not.toBe(child!.id);
    expect(await exportSaved(new Set([item.id]))).toEqual([{ ...item, folderPath: ['Travel', 'Ideas'] }]);
  });

  it('preserves a group move when writing an older copy of the group', async () => {
    await addSaved(item);
    await saveFolder('', 'Travel');
    const [destination] = await db.savedFolders.toArray();
    await moveSavedItem(item.id, destination!.id);
    await addSaved({ ...item, title: 'Edited' });
    expect(await getSaved(item.id)).toMatchObject({ title: 'Edited', folderId: destination!.id });
  });

  it('rejects moving a folder under a descendant or beside a folder with the same name', async () => {
    await importSaved([
      { ...item, folderPath: ['Travel', 'Ideas'] },
      { ...item, id: 'extra', folderPath: ['Work', 'Ideas'] },
    ]);
    const [travel, ideas, work] = await db.savedFolders.toArray();
    await expect(moveFolder(travel!.id, ideas!.id)).rejects.toThrow('в её подпапку');
    await expect(moveFolder(ideas!.id, work!.id)).rejects.toThrow('с таким названием');
    expect(await db.savedFolders.get(ideas!.id)).toMatchObject({ parentId: travel!.id });
  });
});
