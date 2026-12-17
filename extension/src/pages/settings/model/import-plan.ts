import type { SavedItem } from '@/entities/saved';
import { BACKUP_SECTIONS, type Backup, type BackupSection } from './backup-file';

/** A file chosen for import and what was read from it. */
export interface ReadFile {
  name: string;
  backup: Backup;
}

/** A saved record of the import list and the file it is from. */
export interface ImportedSaved {
  item: SavedItem;
  fileName: string;
}

/** What the user marked: whole sections and, in "Saved", single records. */
export interface TransferChoice {
  sections: ReadonlySet<BackupSection>;
  savedIds: ReadonlySet<string>;
}

/** Saved records of all files as one list; a record met in several files is taken from the first one. */
export function savedOfFiles(files: readonly ReadFile[]): ImportedSaved[] {
  const byId = new Map<string, ImportedSaved>();
  for (const file of files)
    for (const item of file.backup.saved ?? [])
      if (!byId.has(item.id)) byId.set(item.id, { item, fileName: file.name });
  return [...byId.values()];
}

/** How many records each section has in the files; a section absent from all files is not in the map. */
export function countSections(files: readonly ReadFile[]): Map<BackupSection, number> {
  const counts = new Map<BackupSection, number>();
  for (const section of BACKUP_SECTIONS) {
    const sizes = files.flatMap((f) => (f.backup[section] === undefined ? [] : [sectionSize(f.backup, section)]));
    if (sizes.length === 0) continue;
    // Saved records repeated in files and settings (taken from the last file only) are counted once.
    if (section === 'saved') counts.set(section, savedOfFiles(files).length);
    else counts.set(section, section === 'settings' ? 1 : sum(sizes));
  }
  return counts;
}

function sectionSize(backup: Backup, section: BackupSection): number {
  if (section === 'saved') return backup.saved?.length ?? 0;
  if (section === 'settings') return 1;
  if (section === 'history') return (backup.history?.snapshots.length ?? 0) + (backup.history?.closedTabs.length ?? 0);
  return backup.searchHistory?.length ?? 0;
}

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

/**
 * The marked part of the files as one backup to apply: the marked saved records, the settings of the last file that
 * has them (they replace the current ones whole), the history and search queries of all files.
 */
export function chooseFromFiles(files: readonly ReadFile[], choice: TransferChoice): Backup {
  const backup: Backup = {};
  const has = (section: BackupSection) => choice.sections.has(section) && files.some((f) => f.backup[section]);
  if (has('saved'))
    backup.saved = savedOfFiles(files).flatMap(({ item }) => (choice.savedIds.has(item.id) ? [item] : []));
  const settings = files.findLast((f) => f.backup.settings)?.backup.settings;
  if (has('settings') && settings) backup.settings = settings;
  if (has('history'))
    backup.history = {
      snapshots: files.flatMap((f) => f.backup.history?.snapshots ?? []),
      closedTabs: files.flatMap((f) => f.backup.history?.closedTabs ?? []),
    };
  if (has('searchHistory')) backup.searchHistory = files.flatMap((f) => f.backup.searchHistory ?? []);
  return backup;
}

/** Checks all sections and individual saved records (pages/settings.md, 8). */
export function isFullExport(choice: TransferChoice, items: readonly Pick<SavedItem, 'id'>[]): boolean {
  return (
    BACKUP_SECTIONS.every((section) => choice.sections.has(section)) &&
    items.every((item) => choice.savedIds.has(item.id))
  );
}
