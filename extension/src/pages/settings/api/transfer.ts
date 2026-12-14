import { importClosedTabs, listClosedTabs } from '@/entities/closed-tab';
import { exportSaved, importSaved, listSaved } from '@/entities/saved';
import { importSearchHistory, listSearchHistory, SEARCH_HISTORY_KEY } from '@/entities/search-query';
import { importHistory, listHistory } from '@/entities/snapshot';
import { DIGEST_TOLD_KEY } from '@/features/watch-digest';
import { browser } from '@/shared/browser';
import {
  BACKUP_SECTIONS,
  type Backup,
  type BackupSection,
  createBackupFile,
  type StoredSettings,
} from '../model/backup-file';
import type { TransferChoice } from '../model/import-plan';

/** How many records of a section were added and how many were already there. */
export type ImportResult = Partial<Record<BackupSection, { added: number; skipped: number }>>;

/** Keys of `storage.local` that are not settings: other sections or service data (docs/extension/pages/settings.md, section 8). */
const NOT_SETTINGS_KEYS: ReadonlySet<string> = new Set([SEARCH_HISTORY_KEY, DIGEST_TOLD_KEY]);

/** The marked sections and saved records of this profile as a backup. */
export async function collectBackup(choice: TransferChoice): Promise<Backup> {
  const backup: Backup = {};
  if (choice.sections.has('saved')) backup.saved = await exportSaved(choice.savedIds);
  if (choice.sections.has('settings')) backup.settings = await readSettings(NOT_SETTINGS_KEYS);
  if (choice.sections.has('history'))
    backup.history = { snapshots: await listHistory(), closedTabs: await listClosedTabs() };
  if (choice.sections.has('searchHistory')) backup.searchHistory = await listSearchHistory();
  return backup;
}

/** The full export used by the weekly backup (docs/extension/specification.md, section 3.5). */
export async function createFullBackupFile(now = Date.now()): Promise<{ fileName: string; text: string }> {
  const saved = await listSaved();
  const choice = {
    sections: new Set(BACKUP_SECTIONS),
    savedIds: new Set(saved.map((item) => item.id)),
  };
  return createBackupFile(await collectBackup(choice), now);
}

async function readSettings(skipped: ReadonlySet<string>): Promise<StoredSettings> {
  const [sync, local] = await Promise.all([browser.storage.sync.get(null), browser.storage.local.get(null)]);
  return { sync, local: Object.fromEntries(Object.entries(local).filter(([key]) => !skipped.has(key))) };
}

/** Applies a backup: records are added without repeats, settings replace the current ones whole. */
export async function applyBackup(backup: Backup): Promise<ImportResult> {
  const result: ImportResult = {};
  if (backup.saved) result.saved = await importSaved(backup.saved);
  if (backup.history) {
    const snapshots = await importHistory(backup.history.snapshots);
    const closed = await importClosedTabs(backup.history.closedTabs);
    result.history = { added: snapshots.added + closed.added, skipped: snapshots.skipped + closed.skipped };
  }
  if (backup.searchHistory) result.searchHistory = await importSearchHistory(backup.searchHistory);
  if (backup.settings) {
    await replaceSettings(backup.settings, NOT_SETTINGS_KEYS);
    result.settings = { added: 1, skipped: 0 };
  }
  return result;
}

async function replaceSettings(settings: StoredSettings, kept: ReadonlySet<string>): Promise<void> {
  const local = Object.keys(await browser.storage.local.get(null));
  await browser.storage.sync.clear();
  await browser.storage.local.remove(local.filter((key) => !kept.has(key)));
  const incoming = Object.fromEntries(Object.entries(settings.local).filter(([key]) => !kept.has(key)));
  await Promise.all([browser.storage.sync.set(settings.sync), browser.storage.local.set(incoming)]);
}
