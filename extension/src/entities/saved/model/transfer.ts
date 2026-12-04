import { parseBetterOneTab, parseSupaTabs } from './import-other';
import type { SavedItem } from './types';

/** The old export file of "Saved" only; new files are written by the backup (docs/extension/pages/settings.md, section 8). */
const SAVED_FORMAT = 'tabsurd-saved';
const SAVED_VERSION = 1;

/**
 * Reads the saved records of a file that has only them: an old Tabsurd export of "Saved", BetterOneTab or SupaTabs;
 * the format is detected automatically. Returns null for another format; a broken record is an error.
 */
export function parseSavedFile(data: unknown): SavedItem[] | null {
  if (!isObject(data) || data.format !== SAVED_FORMAT) return parseBetterOneTab(data) ?? parseSupaTabs(data) ?? null;
  if (data.version !== SAVED_VERSION) throw new Error(`Неизвестная версия формата: ${String(data.version)}`);
  return parseSavedItems(data.items);
}

/** Checks a list of saved records from a file; a broken record is an error. */
export function parseSavedItems(list: unknown): SavedItem[] {
  if (!Array.isArray(list)) throw new Error('В файле нет списка записей');
  return list.map((item, i) => {
    if (!isSavedItem(item)) throw new Error(`Запись ${i + 1} испорчена`);
    return item;
  });
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isSavedItem(v: unknown): v is SavedItem {
  if (!isObject(v) || !isObject(v.window)) return false;
  const w = v.window;
  return (
    typeof v.id === 'string' &&
    (v.folderPath === undefined ||
      (Array.isArray(v.folderPath) &&
        v.folderPath.every((name) => typeof name === 'string' && name.trim() === name && name.length > 0))) &&
    (v.kind === 'window' || v.kind === 'group') &&
    typeof v.title === 'string' &&
    typeof v.savedAt === 'number' &&
    (v.reason === 'manual' || v.reason === 'auto') &&
    typeof w.uid === 'string' &&
    Array.isArray(w.groups) &&
    w.groups.every((g) => isObject(g) && typeof g.title === 'string' && typeof g.color === 'string') &&
    Array.isArray(w.tabs) &&
    w.tabs.every(
      (t) =>
        isObject(t) &&
        typeof t.url === 'string' &&
        typeof t.title === 'string' &&
        typeof t.group === 'number' &&
        t.group < (w.groups as unknown[]).length,
    )
  );
}
