import type { ClosedTab } from '@/entities/closed-tab';
import { parseSavedFile, parseSavedItems, type SavedItem } from '@/entities/saved';
import type { SearchQuery } from '@/entities/search-query';
import type { Snapshot } from '@/entities/snapshot';

/** Sections of a backup, the same in export and import (docs/extension/pages/settings.md, section 8). */
export type BackupSection = 'saved' | 'settings' | 'history' | 'searchHistory';

export const BACKUP_SECTIONS: readonly BackupSection[] = ['saved', 'settings', 'history', 'searchHistory'];

/** `chrome.storage.sync` and `chrome.storage.local` as they are, by key. */
export interface StoredSettings {
  sync: Record<string, unknown>;
  local: Record<string, unknown>;
}

/** What a backup file holds; a section that was not exported is absent. */
export interface Backup {
  saved?: SavedItem[];
  settings?: StoredSettings;
  history?: { snapshots: Snapshot[]; closedTabs: ClosedTab[] };
  searchHistory?: SearchQuery[];
}

interface BackupFile extends Backup {
  format: typeof FORMAT;
  version: typeof VERSION;
  exportedAt: number;
}

const FORMAT = 'tabsurd';
const VERSION = 1;

/** The file is not JSON, of another format or broken; the message is for the user. */
export class BackupFileError extends Error {
  override name = 'BackupFileError';
}

export function createBackupFile(backup: Backup, now = Date.now()): { fileName: string; text: string } {
  return { fileName: backupFileName(now), text: JSON.stringify(toBackupFile(backup, now), null, 2) };
}

export function toBackupFile(backup: Backup, now = Date.now()): BackupFile {
  return { format: FORMAT, version: VERSION, exportedAt: now, ...backup };
}

export function backupFileName(now = Date.now()): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `tabsurd-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/**
 * Reads an import file: a Tabsurd backup, an old export of "Saved", BetterOneTab or SupaTabs; the format is detected
 * automatically. A broken file is a `BackupFileError` and nothing of it is imported.
 */
export function parseBackupFile(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new BackupFileError('Это не файл JSON');
  }
  try {
    return isObject(data) && data.format === FORMAT ? parseBackup(data) : { saved: parseOther(data) };
  } catch (e) {
    throw e instanceof BackupFileError ? e : new BackupFileError(e instanceof Error ? e.message : String(e));
  }
}

function parseOther(data: unknown): SavedItem[] {
  const saved = parseSavedFile(data);
  if (!saved) throw new BackupFileError('Это не файл экспорта Tabsurd, BetterOneTab или SupaTabs');
  return saved;
}

function parseBackup(data: Record<string, unknown>): Backup {
  if (data.version !== VERSION) throw new BackupFileError(`Неизвестная версия формата: ${String(data.version)}`);
  const backup: Backup = {};
  if (data.saved !== undefined) backup.saved = parseSavedItems(data.saved);
  if (data.settings !== undefined) backup.settings = parseSettings(data.settings);
  if (data.history !== undefined) backup.history = parseHistory(data.history);
  if (data.searchHistory !== undefined) backup.searchHistory = parseSearchHistory(data.searchHistory);
  return backup;
}

function parseSettings(v: unknown): StoredSettings {
  if (!isObject(v) || !isObject(v.sync) || !isObject(v.local)) throw new BackupFileError('Настройки в файле испорчены');
  return { sync: v.sync, local: v.local };
}

function parseHistory(v: unknown): { snapshots: Snapshot[]; closedTabs: ClosedTab[] } {
  if (
    !isObject(v) ||
    !isListOf(v.snapshots, (s) => typeof s.takenAt === 'number' && Array.isArray(s.windows)) ||
    !isListOf(
      v.closedTabs,
      (t) => typeof t.url === 'string' && typeof t.title === 'string' && typeof t.closedAt === 'number',
    )
  )
    throw new BackupFileError('История окон в файле испорчена');
  return { snapshots: v.snapshots as unknown as Snapshot[], closedTabs: v.closedTabs as unknown as ClosedTab[] };
}

function parseSearchHistory(v: unknown): SearchQuery[] {
  const isQuery = (q: Record<string, unknown>) =>
    typeof q.query === 'string' && typeof q.usedAt === 'number' && typeof q.count === 'number';
  if (!isListOf(v, isQuery)) throw new BackupFileError('История поиска в файле испорчена');
  return v as unknown as SearchQuery[];
}

function isListOf(v: unknown, check: (item: Record<string, unknown>) => boolean): v is Record<string, unknown>[] {
  return Array.isArray(v) && v.every((item) => isObject(item) && check(item));
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
