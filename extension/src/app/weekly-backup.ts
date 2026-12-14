import { createFullBackupFile } from '@/pages/settings';
import { browser } from '@/shared/browser';
import { db } from '@/shared/db';

/** Alarm and IndexedDB keys for the weekly export (docs/extension/specification.md, section 3.5). */
export const WEEKLY_BACKUP_ALARM = 'weekly-data-backup';

const NEXT_BACKUP_KEY = 'weeklyBackupNextAt';
const LAST_BACKUP_KEY = 'weeklyBackupLastAt';
const RETRY_DELAY_MINUTES = 60;

let backupRun: Promise<void> | undefined;

/** Schedules the next weekly export or runs one that became due while Chrome was closed. */
export async function ensureWeeklyBackup(): Promise<void> {
  const nextAt = await _readBackupTime(NEXT_BACKUP_KEY);
  const now = Date.now();
  if (nextAt === undefined) {
    await _scheduleBackup(_nextWeeklyBackupAt(now));
    return;
  }
  if (now >= nextAt) {
    await _runBackup();
    return;
  }

  const alarm = await browser.alarms.get(WEEKLY_BACKUP_ALARM);
  if (!alarm || alarm.scheduledTime !== nextAt) await _createBackupAlarm(nextAt);
}

/** Handles the scheduled alarm and skips a duplicate event after a successful export. */
export function onWeeklyBackupAlarm(): Promise<void> {
  return ensureWeeklyBackup();
}

/** Returns the timestamp of the next Sunday at 4:00 in the current local time zone. */
export function _nextWeeklyBackupAt(now: number): number {
  const next = new Date(now);
  next.setHours(4, 0, 0, 0);
  const daysUntilSunday = (7 - next.getDay()) % 7;
  next.setDate(next.getDate() + daysUntilSunday);
  if (next.getTime() <= now) next.setDate(next.getDate() + 7);
  return next.getTime();
}

async function _runBackup(): Promise<void> {
  if (backupRun) return backupRun;
  backupRun = _createAndDownloadBackup().finally(() => {
    backupRun = undefined;
  });
  return backupRun;
}

async function _createAndDownloadBackup(): Promise<void> {
  const exportedAt = Date.now();
  try {
    const file = await createFullBackupFile(exportedAt);
    await browser.downloads.download({
      url: `data:application/json;charset=utf-8,${encodeURIComponent(file.text)}`,
      filename: `Tabsurd backups/${file.fileName}`,
      conflictAction: 'uniquify',
      saveAs: false,
    });
    const nextAt = _nextWeeklyBackupAt(Date.now());
    await db.meta.bulkPut([
      { key: LAST_BACKUP_KEY, value: exportedAt },
      { key: NEXT_BACKUP_KEY, value: nextAt },
    ]);
    await _createBackupAlarm(nextAt);
  } catch (error) {
    await browser.alarms.create(WEEKLY_BACKUP_ALARM, { delayInMinutes: RETRY_DELAY_MINUTES }).catch((scheduleError) => {
      console.error('Could not schedule a retry for the weekly backup', scheduleError);
    });
    throw error;
  }
}

async function _readBackupTime(key: string): Promise<number | undefined> {
  const record = await db.meta.get(key);
  return typeof record?.value === 'number' ? record.value : undefined;
}

async function _scheduleBackup(nextAt: number): Promise<void> {
  await db.meta.put({ key: NEXT_BACKUP_KEY, value: nextAt });
  await _createBackupAlarm(nextAt);
}

async function _createBackupAlarm(nextAt: number): Promise<void> {
  await browser.alarms.create(WEEKLY_BACKUP_ALARM, { when: nextAt });
}
