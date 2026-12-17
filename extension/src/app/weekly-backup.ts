import { createFullBackupFile } from '@/pages/settings';
import {
  BACKUP_LIMIT,
  BACKUP_STATE_KEY,
  type BackupState,
  backupWarning,
  EXPORT_BACKUP,
  RETRY_BACKUP,
  readBackupState,
} from '@/shared/backup';
import { browser } from '@/shared/browser';
import { db } from '@/shared/db';
import { errorText, HOUR, MINUTE } from '@/shared/lib';

export const WEEKLY_BACKUP_ALARM = 'weekly-data-backup';
const NEXT_BACKUP_KEY = 'weeklyBackupNextAt';
const LAST_BACKUP_KEY = 'weeklyBackupLastAt';
const RETRY_DELAY = 12 * HOUR;
// Recover if the worker misses a terminal download event.
const CHECK_DELAY = 5 * MINUTE;
type Trigger = 'scheduled' | typeof RETRY_BACKUP | typeof EXPORT_BACKUP | number;
let pending = Promise.resolve();

/** Registers worker wakeups for tracked downloads and manual exports (extension/specification.md, 3.5). */
export function listenForBackupEvents(): void {
  browser.downloads.onChanged.addListener((delta) => {
    if (delta.state?.current === 'complete' || delta.state?.current === 'interrupted')
      void ensureWeeklyBackup(delta.id).catch(console.error);
  });
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    if ((message !== RETRY_BACKUP && message !== EXPORT_BACKUP) || !sender.url?.startsWith(browser.runtime.getURL('/')))
      return false;
    void ensureWeeklyBackup(message).then(
      () => respond({}),
      (error) => respond({ error: errorText(error) }),
    );
    return true;
  });
}

/** Serializes alarms, worker starts and terminal events (extension/specification.md, 3.5). */
export function ensureWeeklyBackup(trigger: Trigger = 'scheduled'): Promise<void> {
  const run = pending.then(() => _runBackup(trigger));
  pending = run.catch(() => {});
  return run;
}

/** Returns the next local Sunday at 04:00 (extension/specification.md, 3.5). */
export function _nextWeeklyBackupAt(now: number): number {
  const next = new Date(now);
  next.setHours(4, 0, 0, 0);
  next.setDate(next.getDate() + ((7 - next.getDay()) % 7));
  if (next.getTime() <= now) next.setDate(next.getDate() + 7);
  return next.getTime();
}

async function _runBackup(trigger: Trigger): Promise<void> {
  const stored = await readBackupState();
  if (typeof trigger === 'number' && stored?.downloadId !== trigger) return;
  const now = Date.now();
  const weekEnd = _nextWeeklyBackupAt(now);
  const nextAt = stored?.nextAt ?? (await db.meta.get(NEXT_BACKUP_KEY))?.value;
  const state: BackupState = stored ?? { attempts: 0, weekEnd, nextAt: typeof nextAt === 'number' ? nextAt : weekEnd };
  if (now >= state.weekEnd) {
    state.attempts = 0;
    state.nextAt = state.weekEnd;
    state.weekEnd = weekEnd;
  }
  if (state.downloadId !== undefined) {
    if (trigger === EXPORT_BACKUP) throw new Error('Резервная копия уже скачивается.');
    return _checkDownload(state, state.downloadId);
  }
  if (trigger === RETRY_BACKUP && !state.error) return;
  if (trigger === 'scheduled' && now < state.nextAt) {
    if (!stored) return _save(state);
    const alarm = await browser.alarms.get(WEEKLY_BACKUP_ALARM);
    if (alarm?.scheduledTime !== state.nextAt) await _schedule(state.nextAt);
    return;
  }
  if (trigger === 'scheduled') {
    state.attempts++;
    state.nextAt = state.attempts >= BACKUP_LIMIT ? weekEnd : Math.min(now + RETRY_DELAY, weekEnd);
    await _save(state);
  }
  let id: number;
  try {
    const file = await createFullBackupFile(now);
    id = await browser.downloads.download({
      url: `data:application/json;charset=utf-8,${encodeURIComponent(file.text)}`,
      filename: trigger === EXPORT_BACKUP ? file.fileName : `Tabsurd backups/${file.fileName}`,
      conflictAction: 'uniquify',
      ...(trigger === EXPORT_BACKUP ? {} : { saveAs: false }),
    });
  } catch (error) {
    await _fail(state, errorText(error), trigger === 'scheduled');
    if (trigger === EXPORT_BACKUP) throw error;
    return;
  }
  state.automatic = trigger === 'scheduled';
  state.downloadId = id;
  await _save(state);
  // The download can complete before its ID has been persisted.
  await _checkDownload(state, id);
}

async function _checkDownload(state: BackupState, id: number): Promise<void> {
  // Arm the next check before querying Chrome in case the query fails.
  await _schedule(Date.now() + CHECK_DELAY);
  const [item] = await browser.downloads.search({ id });
  if (item?.state === 'in_progress') return;
  delete state.downloadId;
  if (item?.state === 'complete') {
    const now = Date.now();
    const weekEnd = _nextWeeklyBackupAt(now);
    await _save({ attempts: 0, nextAt: weekEnd, weekEnd }, now);
    return;
  }
  const reasons: Record<string, string> = {
    FILE_NO_SPACE: 'Недостаточно места на диске.',
    FILE_ACCESS_DENIED: 'Нет доступа к папке загрузок.',
    USER_CANCELED: 'Загрузка отменена пользователем.',
  };
  const reason = item?.error
    ? (reasons[item.error] ?? `Загрузка прервана (${item.error}).`)
    : 'Chrome не подтвердил сохранение файла.';
  await _fail(state, reason, state.automatic === true);
}

async function _fail(state: BackupState, reason: string, automatic: boolean): Promise<void> {
  delete state.automatic;
  state.error = reason;
  if (automatic && state.attempts < BACKUP_LIMIT) state.nextAt = Math.min(Date.now() + RETRY_DELAY, state.weekEnd);
  await _save(state);
  await browser.notifications.create(`weekly-backup-${Date.now()}`, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    title: 'Tabsurd — ошибка резервного копирования',
    message: backupWarning(state),
  });
}

async function _save(state: BackupState, completedAt?: number): Promise<void> {
  await db.meta.bulkPut([
    { key: BACKUP_STATE_KEY, value: structuredClone(state) },
    { key: NEXT_BACKUP_KEY, value: state.nextAt },
    ...(completedAt === undefined ? [] : [{ key: LAST_BACKUP_KEY, value: completedAt }]),
  ]);
  if (state.downloadId === undefined) await _schedule(state.nextAt);
}

async function _schedule(when: number): Promise<void> {
  await browser.alarms.create(WEEKLY_BACKUP_ALARM, { when });
}
