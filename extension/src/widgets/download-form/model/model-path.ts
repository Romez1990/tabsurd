import type { FolderHint, FolderListing, LibraryRoot } from '@/entities/download';
import { displayPath } from '@/shared/lib';

/** The folder of a video inside a model when there is no previous selection (docs/extension/pages/downloads.md, section 0). */
export const DEFAULT_INSIDE = 'New';

/** The most hints the service gives; a full answer may have left the wanted name out. */
const HINT_LIMIT = 10;
const NEW_NAME = /^[A-Za-z0-9 -]+$/;
/** Outside models a tag starts with it (tidy-reel/docs/specification.md, section 3.4). */
const TAG_PREFIX = '_';

/** A path as the form shows it: from the name of the library, `R lang T/Dance/Alice`; other paths with `/` only. */
export function libraryPath(folder: string, roots: readonly LibraryRoot[]): string {
  const shown = displayPath(folder);
  const root = roots.find((item) => isInside(shown, displayPath(item.path)));
  if (!root) return shown;
  const rest = shown.slice(displayPath(root.path).length).replace(/^\//, '');
  return rest ? `${root.name}/${rest}` : root.name;
}

/** A local drive path can be entered without a library name. */
export function isDrivePath(path: string): boolean {
  return /^[a-z]:[\\/]/i.test(path);
}

/** Resolve a drive path or a path starting with a known library name. */
export function absolutePath(shown: string, roots: readonly LibraryRoot[]): string | null {
  if (isDrivePath(shown)) return shown.replaceAll('/', '\\');
  const [name, ...rest] = shown.split(/[\\/]/).map((part) => part.trim());
  const root = roots.find((item) => item.name.toLowerCase() === name?.toLowerCase());
  if (!root) return null;
  return [root.path, ...rest.filter(Boolean)].join('\\');
}

/** The path of a folder inside the model with `/`, "" if it is the model itself and null outside it. */
export function insidePath(model: string, folder: string): string | null {
  const shown = displayPath(folder);
  const base = displayPath(model);
  return isInside(shown, base) ? shown.slice(base.length).replace(/^\//, '') : null;
}

/** The folder of the model where a path written inside it points; an empty path selects the root. */
export function folderInside(model: string, inside: string): string {
  const parts = inside
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  return [model, ...parts].join('\\');
}

/**
 * The model a full folder lies in or is, by the kinds of the folders the service lists from the library down; null
 * outside models. The form does not classify folders itself (docs/extension/pages/downloads.md, section 0).
 */
export async function modelOfFolder(
  folder: string,
  roots: readonly LibraryRoot[],
  list: (path: string) => Promise<FolderListing>,
  models: readonly string[] = [],
): Promise<string | null> {
  const known = models.find((model) => insidePath(model, folder) !== null);
  if (known) return known;
  const root = roots.find((item) => isInside(displayPath(folder), displayPath(item.path)));
  if (!root) return null;
  const parts = displayPath(folder).slice(displayPath(root.path).length).split('/').filter(Boolean);
  let parent = root.path.replace(/[\\/]$/, '');
  for (const part of parts) {
    const listing = await list(parent);
    const child = listing.folders.find((item) => item.name.toLowerCase() === part.toLowerCase());
    if (!child) return null;
    if (child.kind === 'model') return child.path;
    parent = child.path;
  }
  return null;
}

function isInside(folder: string, base: string): boolean {
  const lower = folder.toLowerCase();
  const root = base.toLowerCase().replace(/\/$/, '');
  return lower === root || lower.startsWith(`${root}/`);
}

/**
 * What the form learned from the answers of the service while the path was typed: how the existing folders, categories
 * and tags are written, and which folders are there. It fixes the case and finds the parts that are new.
 */
export class PathKnowledge {
  private readonly hints = new Map<string, FolderHint>();
  private readonly answers: { parents: string; prefix: string; full: boolean }[] = [];

  /** Remembers the answer for `typed`: the part after the last `/` is what the hints are for. */
  learn(parents: readonly string[], typed: string, hints: readonly FolderHint[]): void {
    const key = parentsKey(parents);
    for (const hint of hints) this.hints.set(`${key}/${hint.name.toLowerCase()}`, hint);
    this.answers.push({ parents: key, prefix: typed.trim().toLowerCase(), full: hints.length < HINT_LIMIT });
  }

  /** The way an existing folder, category or tag is written, if it is known. */
  spelling(parents: readonly string[], name: string): string | undefined {
    return this.hints.get(`${parentsKey(parents)}/${name.toLowerCase()}`)?.name;
  }

  /** Whether the part is surely a new folder: an answer for it had no folder of that name. */
  isNew(parents: readonly string[], name: string): boolean {
    const key = parentsKey(parents);
    const lower = name.toLowerCase();
    if (this.hints.has(`${key}/${lower}`)) return !this.hints.get(`${key}/${lower}`)?.exists;
    return this.answers.some((answer) => answer.parents === key && answer.full && lower.startsWith(answer.prefix));
  }
}

function parentsKey(parents: readonly string[]): string {
  return parents.join('/').toLowerCase();
}

/**
 * Fixes the path while it is typed so that the name to be created is visible: the spelling of a known folder, else a
 * capital first letter; edge spaces of finished parts and repeated spaces go. A space at the end of the part still
 * being typed stays.
 */
export function fixTypedPath(typed: string, knowledge: PathKnowledge): string {
  if (isDrivePath(typed)) return displayPath(typed);
  const parts = typed.split('/');
  const fixed: string[] = [];
  for (const [index, raw] of parts.entries()) {
    const last = index === parts.length - 1;
    const squeezed = raw.replace(/ {2,}/g, ' ');
    const part = last ? squeezed.trimStart() : squeezed.trim();
    const name = part.trimEnd();
    if (!name) {
      fixed.push(part);
      continue;
    }
    const known = knowledge.spelling(
      fixed.map((item) => item.trim()),
      name,
    );
    fixed.push((known ?? capitalized(name)) + part.slice(name.length));
  }
  return fixed.join('/');
}

/** A capital first letter; a tag gets it after its `_`. */
function capitalized(name: string): string {
  const start = name.startsWith(TAG_PREFIX) ? TAG_PREFIX.length : 0;
  return name.slice(0, start) + name.charAt(start).toUpperCase() + name.slice(start + 1);
}

/** Whether a part of the path is surely a folder that is not there yet. */
export function hasNewPart(path: string, knowledge: PathKnowledge): boolean {
  const parts = path.split('/').map((part) => part.trim());
  return parts.some((name, index) => name !== '' && knowledge.isNew(parts.slice(0, index), name));
}

/**
 * The problem of the first part that is surely new and is named wrong, or null. Inside a model a new folder has only
 * Latin letters, digits, spaces and hyphens; outside models it is a tag: `_`, then the same (docs/extension/pages/downloads.md,
 * section 0).
 */
export function newNameProblem(path: string, knowledge: PathKnowledge, insideModel = true): string | null {
  const parts = path.split('/').map((part) => part.trim());
  for (const [index, name] of parts.entries()) {
    if (!name || !knowledge.isNew(parts.slice(0, index), name)) continue;
    if (insideModel && !NEW_NAME.test(name)) return `Имя новой папки «${name}»: только латиница, цифры, пробел и дефис`;
    if (!insideModel && !isNewTag(name))
      return `Новая папка вне модели — тег «${name}»: «_», затем латиница, цифры, пробел и дефис`;
  }
  return null;
}

function isNewTag(name: string): boolean {
  const rest = name.slice(TAG_PREFIX.length).trim();
  return name.startsWith(TAG_PREFIX) && rest !== '' && NEW_NAME.test(rest);
}
