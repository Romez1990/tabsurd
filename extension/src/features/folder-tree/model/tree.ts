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

/** The paths of all folders below the root. */
export function folderPaths(folder: TreeFolder): string[] {
  return folder.folders.flatMap((child) => [child.path, ...folderPaths(child)]);
}

/** The files that can be checked, in the order of the tree. */
export function selectable(folder: TreeFolder, reasonOf: ReasonOf): string[] {
  return filesOf(folder)
    .filter((file) => reasonOf(file) === null)
    .map((file) => file.path);
}

/**
 * The shown rows that can be checked, top to bottom, by path, with the files each stands for: a folder stands for its
 * files to check, closed or open (docs/extension/specification.md, section 2, «Список с галочками»).
 */
export function checkableRows(
  folder: TreeFolder,
  open: ReadonlySet<string>,
  reasonOf: ReasonOf,
): Map<string, readonly string[]> {
  const rows = new Map<string, readonly string[]>();
  const add = (level: TreeFolder) => {
    for (const child of level.folders) {
      const paths = selectable(child, reasonOf);
      if (paths.length > 0) rows.set(child.path, paths);
      if (open.has(child.path)) add(child);
    }
    for (const file of level.files) if (reasonOf(file) === null) rows.set(file.path, [file.path]);
  };
  add(folder);
  return rows;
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
