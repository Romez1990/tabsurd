import type { FolderHint, LibraryRoot } from '@/entities/download';
import { displayPath } from '@/shared/lib';

/** The folder of a video inside a model when nothing else is written (docs/extension/pages/downloads.md, section 0). */
export const DEFAULT_INSIDE = 'New';

/** The most hints the service gives; a full answer may have left the wanted name out. */
const HINT_LIMIT = 10;
const NEW_NAME = /^[A-Za-z0-9 -]+$/;

/** A path as the form shows it: from the name of the library, `R lang T/Dance/Alice`; other paths with `/` only. */
export function libraryPath(folder: string, roots: readonly LibraryRoot[]): string {
  const shown = displayPath(folder);
  const root = roots.find((item) => isInside(shown, displayPath(item.path)));
  if (!root) return shown;
  const rest = shown.slice(displayPath(root.path).length).replace(/^\//, '');
  return rest ? `${root.name}/${rest}` : root.name;
}

/** The full folder of a path written from the name of a library; null if the library is not known. */
export function absolutePath(shown: string, roots: readonly LibraryRoot[]): string | null {
  const [name, ...rest] = shown.split(/[\\/]/).map((part) => part.trim());
  const root = roots.find((item) => item.name.toLowerCase() === name?.toLowerCase());
  if (!root) return null;
  return [root.path, ...rest.filter(Boolean)].join('\\');
}

/** The path of a folder inside the model with `/`, "" if it is the model itself or lies outside it. */
export function insidePath(model: string, folder: string): string {
  const shown = displayPath(folder);
  const base = displayPath(model);
  return isInside(shown, base) ? shown.slice(base.length).replace(/^\//, '') : '';
}

/** The folder of the model where a path written inside it points; an empty path is `New`. */
export function folderInside(model: string, inside: string): string {
  const parts = inside
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  return [model, ...(parts.length ? parts : [DEFAULT_INSIDE])].join('\\');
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
    fixed.push((known ?? `${name.charAt(0).toUpperCase()}${name.slice(1)}`) + part.slice(name.length));
  }
  return fixed.join('/');
}

/** The problem of the first part that is surely new and has a forbidden character, or null. */
export function newNameProblem(path: string, knowledge: PathKnowledge): string | null {
  const parts = path.split('/').map((part) => part.trim());
  for (const [index, name] of parts.entries()) {
    if (name && !NEW_NAME.test(name) && knowledge.isNew(parts.slice(0, index), name))
      return `Имя новой папки «${name}»: только латиница, цифры, пробел и дефис`;
  }
  return null;
}
