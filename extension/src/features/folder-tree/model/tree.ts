/** A video of the chosen folder (tidy-reel/docs/local_service/local_service.md, section 7.4.1). */
export interface TreeFile {
  /** The full path. */
  path: string;
  token: string | null;
  compressed_copy: boolean;
  modified_ms: number | null;
  error: string | null;
  /** A censored version (`_censored` in the name). */
  censored: boolean;
}

/** A folder of the tree: its folders and files. */
export interface TreeFolder {
  name: string;
  /** The full path. */
  path: string;
  modified_ms: number | null;
  folders: TreeFolder[];
  files: TreeFile[];
}

/** Why a file cannot be checked; null — it can. Each form says its own (docs/extension/queues.md, section 1.1). */
export type ReasonOf = (file: TreeFile) => string | null;

/** The tree of the videos under the root; folders without videos do not appear. */
export function buildTree(
  root: string,
  files: readonly TreeFile[],
  modified: Record<string, number | null> = {},
): TreeFolder {
  const top: TreeFolder = { name: lastPart(root), path: root, modified_ms: null, folders: [], files: [] };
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
        const path = `${folder.path.replace(/[\\/]+$/, '')}${separator}${part}`;
        next = { name: part, path, modified_ms: modified[path] ?? null, folders: [], files: [] };
        folder.folders.push(next);
      }
      folder = next;
    }
    folder.files.push(file);
  }
  return top;
}

/** All the files of the folder and of the folders inside it. */
export function filesOf(folder: TreeFolder): TreeFile[] {
  return orderedChildren(folder).flatMap((child) => ('folders' in child ? filesOf(child) : [child]));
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
    for (const child of orderedChildren(level)) {
      if ('folders' in child) {
        const paths = selectable(child, reasonOf);
        if (paths.length > 0) rows.set(child.path, paths);
        if (open.has(child.path)) add(child);
      } else if (reasonOf(child) === null) rows.set(child.path, [child.path]);
    }
  };
  add(folder);
  return rows;
}

/** Return the sibling rows in display and selection order (docs/extension/queues.md, section 1.1). */
export function orderedChildren(folder: TreeFolder): (TreeFile | TreeFolder)[] {
  return [...folder.folders, ...folder.files].sort(
    (left, right) =>
      (right.modified_ms ?? Number.NEGATIVE_INFINITY) - (left.modified_ms ?? Number.NEGATIVE_INFINITY) ||
      lastPart(left.path).localeCompare(lastPart(right.path), undefined, { sensitivity: 'base' }),
  );
}

/** Return the reason common to both queue forms (docs/extension/queues.md, section 1.1). */
export const queueFileReason: ReasonOf = (file) => (file.compressed_copy ? 'Сжатая копия' : file.error);

export function lastPart(path: string): string {
  return (
    path
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop() ?? path
  );
}
