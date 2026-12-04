export const ROOT_FOLDER_ID = '';

export interface SavedFolder {
  id: string;
  parentId: string;
  name: string;
}

/** Find the ancestors of a folder, ordered from the root (saved.md, section 2). */
export function folderTrail(folders: readonly SavedFolder[], id: string): SavedFolder[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const trail: SavedFolder[] = [];
  const visited = new Set<string>();
  let folder = byId.get(id);
  while (folder && !visited.has(folder.id)) {
    visited.add(folder.id);
    trail.push(folder);
    folder = byId.get(folder.parentId);
  }
  return trail.reverse();
}

/** Find a folder and all of its descendants (saved.md, section 2). */
export function folderBranch(folders: readonly SavedFolder[], id: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const folder of folders) {
    const siblings = children.get(folder.parentId) ?? [];
    siblings.push(folder.id);
    children.set(folder.parentId, siblings);
  }
  const branch = new Set([id]);
  for (const parent of branch) {
    for (const child of children.get(parent) ?? []) branch.add(child);
  }
  return branch;
}
