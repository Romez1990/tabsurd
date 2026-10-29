/** A video of the chosen folder (tidy-reel/docs/local_service/local_service.md, section 7.4.1). */
export interface TreeFile {
  /** The full path. */
  path: string;
  /** The files database knows it; otherwise it needs the indexing. */
  in_files: boolean;
  /** A censored version (`_censored` in the name). */
  censored: boolean;
}

/** A folder of the tree: its folders by name, then its files by name. */
export interface TreeFolder {
  name: string;
  /** The full path. */
  path: string;
  folders: TreeFolder[];
  files: TreeFile[];
}

/** Why a file cannot be checked; null — it can. Each form says its own (docs/extension/queues.md, section 1.1). */
export type ReasonOf = (file: TreeFile) => string | null;

export type FolderState = 'all' | 'some' | 'none';

/** The tree of the videos under the root; folders without videos do not appear. */
export function buildTree(root: string, files: readonly TreeFile[]): TreeFolder {
  const top: TreeFolder = { name: lastPart(root), path: root, folders: [], files: [] };
  const separator = root.includes('\\') ? '\\' : '/';
  for (const file of files) {
    const parts = file.path
      .slice(root.length)
      .replace(/^[\\/]+/, '')
      .split(/[\\/]/);
    let folder = top;
    for (const part of parts.slice(0, -1)) {
      let next = folder.folders.find((child) => child.name === part);
      if (!next) {
        next = { name: part, path: `${folder.path}${separator}${part}`, folders: [], files: [] };
        folder.folders.push(next);
      }
      folder = next;
    }
    folder.files.push(file);
  }
  sortTree(top);
  return top;
}

/** All the files of the folder and of the folders inside it. */
export function filesOf(folder: TreeFolder): TreeFile[] {
  return [...folder.files, ...folder.folders.flatMap(filesOf)];
}

/** The files that can be checked, in the order of the tree. */
export function selectable(folder: TreeFolder, reasonOf: ReasonOf): string[] {
  return filesOf(folder)
    .filter((file) => reasonOf(file) === null)
    .map((file) => file.path);
}

/** All checked, none, or some; a folder without files to check is «none». */
export function folderState(folder: TreeFolder, checked: ReadonlySet<string>, reasonOf: ReasonOf): FolderState {
  const paths = selectable(folder, reasonOf);
  const on = paths.filter((path) => checked.has(path)).length;
  if (on === 0) return 'none';
  return on === paths.length ? 'all' : 'some';
}

/** A click on the box of a folder: all of it checked becomes none, anything else becomes all. */
export function toggleFolder(folder: TreeFolder, checked: ReadonlySet<string>, reasonOf: ReasonOf): Set<string> {
  const next = new Set(checked);
  const on = folderState(folder, checked, reasonOf) !== 'all';
  for (const path of selectable(folder, reasonOf)) {
    if (on) next.add(path);
    else next.delete(path);
  }
  return next;
}

export function toggleFile(path: string, checked: ReadonlySet<string>): Set<string> {
  const next = new Set(checked);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  return next;
}

function sortTree(folder: TreeFolder): void {
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  folder.folders.sort(byName);
  folder.files.sort((a, b) => byName({ name: lastPart(a.path) }, { name: lastPart(b.path) }));
  for (const child of folder.folders) sortTree(child);
}

export function lastPart(path: string): string {
  return (
    path
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop() ?? path
  );
}
