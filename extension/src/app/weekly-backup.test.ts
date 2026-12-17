import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_STATE_KEY, EXPORT_BACKUP, RETRY_BACKUP } from '@/shared/backup';
import { _nextWeeklyBackupAt, ensureWeeklyBackup } from './weekly-backup';

const mocks = vi.hoisted(() => ({
  meta: new Map<string, unknown>(),
  alarm: null as { scheduledTime: number } | null,
  createFullBackupFile: vi.fn(),
  search: vi.fn(),
  notify: vi.fn(),
  download: vi.fn(),
  createAlarm: vi.fn(),
}));

vi.mock('@/pages/settings', () => ({ createFullBackupFile: mocks.createFullBackupFile }));
vi.mock('@/shared/db', () => ({
  db: {
    meta: {
      get: async (key: string) => {
        const value = mocks.meta.get(key);
        return value === undefined ? undefined : { key, value: structuredClone(value) };
      },
      put: async (record: { key: string; value: number }) => mocks.meta.set(record.key, record.value),
      bulkPut: async (records: { key: string; value: number }[]) => {
        for (const record of records) mocks.meta.set(record.key, record.value);
      },
    },
  },
}));
vi.mock('@/shared/browser', () => ({
  browser: {
    alarms: {
      get: async () => mocks.alarm,
      create: mocks.createAlarm,
    },
    downloads: { download: mocks.download, search: mocks.search },
    runtime: { getURL: String },
    notifications: { create: mocks.notify },
  },
}));

describe('weekly backup', () => {
  beforeEach(() => {
    mocks.meta.clear();
    mocks.alarm = null;
    mocks.search.mockReset().mockResolvedValue([{ state: 'complete' }]);
    mocks.notify.mockReset().mockResolvedValue('id');
    mocks.createFullBackupFile.mockReset().mockResolvedValue({ fileName: 'backup.json', text: '{}' });
    mocks.download.mockReset().mockResolvedValue(1);
    mocks.createAlarm.mockReset().mockImplementation(async (_name, options) => {
      mocks.alarm = { scheduledTime: options.when ?? Date.now() + (options.delayInMinutes ?? 0) * 60_000 };
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('schedules the first export for Sunday at 4:00 local time', async () => {
    const now = new Date(2026, 11, 13, 3, 0).getTime();
    vi.spyOn(Date, 'now').mockReturnValue(now);

    await ensureWeeklyBackup();

    const expected = new Date(2026, 11, 13, 4, 0).getTime();
    expect(mocks.meta.get('weeklyBackupNextAt')).toBe(expected);
    expect(mocks.alarm?.scheduledTime).toBe(expected);
  });

  it('downloads every export section to the Downloads subfolder after a missed alarm', async () => {
    const now = new Date(2026, 11, 15, 8, 0).getTime();
    vi.spyOn(Date, 'now').mockReturnValue(now);
    mocks.meta.set('weeklyBackupNextAt', now - 7 * 24 * 60 * 60 * 1000);
    mocks.createFullBackupFile.mockResolvedValue({ fileName: 'tabsurd-2026-12-15.json', text: '{"format":"tabsurd"}' });

    await ensureWeeklyBackup();
    await ensureWeeklyBackup();

    expect(mocks.createFullBackupFile).toHaveBeenCalledTimes(1);
    expect(mocks.download).toHaveBeenCalledWith({
      url: 'data:application/json;charset=utf-8,%7B%22format%22%3A%22tabsurd%22%7D',
      filename: 'Tabsurd backups/tabsurd-2026-12-15.json',
      conflictAction: 'uniquify',
      saveAs: false,
    });
    expect(mocks.meta.get('weeklyBackupLastAt')).toBe(now);
    expect(mocks.alarm?.scheduledTime).toBe(_nextWeeklyBackupAt(now));
  });

  it('retries an export that could not start', async () => {
    const now = new Date(2026, 11, 15, 8, 0).getTime();
    vi.spyOn(Date, 'now').mockReturnValue(now);
    mocks.meta.set('weeklyBackupNextAt', now - 1);
    mocks.createFullBackupFile.mockResolvedValue({ fileName: 'backup.json', text: '{}' });
    mocks.download.mockRejectedValue(new Error('download failed'));

    await ensureWeeklyBackup();
    expect(mocks.alarm?.scheduledTime).toBe(now + 12 * 60 * 60 * 1000);
    expect(mocks.meta.get('weeklyBackupNextAt')).toBe(mocks.alarm?.scheduledTime);
    expect(mocks.notify).toHaveBeenCalledOnce();
  });
  it('only records success after Chrome confirms completion across worker starts', async () => {
    mocks.meta.set('weeklyBackupNextAt', 0);
    mocks.search.mockResolvedValue([{ state: 'in_progress' }]);
    await ensureWeeklyBackup();
    await ensureWeeklyBackup();
    expect(mocks.meta.has('weeklyBackupLastAt')).toBe(false);
    expect(mocks.download).toHaveBeenCalledOnce();
    mocks.search.mockResolvedValue([{ state: 'complete' }]);
    await ensureWeeklyBackup();
    expect(mocks.search).toHaveBeenCalledWith({ id: 1 });
    expect(mocks.meta.has('weeklyBackupLastAt')).toBe(true);
  });

  it('limits interrupted downloads to three per week and resumes on Sunday', async () => {
    const now = new Date(2026, 11, 13, 4).getTime();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    mocks.meta.set('weeklyBackupNextAt', now);
    mocks.search.mockResolvedValue([{ state: 'interrupted', error: 'FILE_NO_SPACE' }]);
    for (let attempt = 0; attempt < 3; attempt++) {
      clock.mockReturnValue(now + attempt * 12 * 3600000);
      await ensureWeeklyBackup();
      await ensureWeeklyBackup(1);
    }
    await ensureWeeklyBackup();
    expect(mocks.download).toHaveBeenCalledTimes(3);
    expect(mocks.notify).toHaveBeenCalledTimes(3);
    expect(mocks.meta.get(BACKUP_STATE_KEY)).toMatchObject({ attempts: 3, error: 'Недостаточно места на диске.' });
    expect(mocks.alarm?.scheduledTime).toBe(_nextWeeklyBackupAt(now));
    clock.mockReturnValue(_nextWeeklyBackupAt(now));
    await ensureWeeklyBackup();
    expect(mocks.meta.get(BACKUP_STATE_KEY)).toMatchObject({ attempts: 1 });
  });
  it.each([RETRY_BACKUP, EXPORT_BACKUP] as const)('clears errors only after completion of %s', async (command) => {
    mocks.meta.set('weeklyBackupNextAt', 0);
    mocks.createFullBackupFile.mockRejectedValueOnce(new Error('JSON'));
    await ensureWeeklyBackup();
    const retry = mocks.alarm?.scheduledTime;
    mocks.search.mockResolvedValue([{ state: 'interrupted', error: 'USER_CANCELED' }]);
    await ensureWeeklyBackup(command);
    expect(mocks.meta.get(BACKUP_STATE_KEY)).toMatchObject({
      attempts: 1,
      nextAt: retry,
      error: 'Загрузка отменена пользователем.',
    });
    mocks.search.mockResolvedValue([{ state: 'in_progress' }]);
    await ensureWeeklyBackup(command);
    await ensureWeeklyBackup(99);
    expect(mocks.meta.get(BACKUP_STATE_KEY)).toHaveProperty('error');
    mocks.search.mockResolvedValue([{ state: 'complete' }]);
    await ensureWeeklyBackup(1);
    expect(mocks.meta.get(BACKUP_STATE_KEY)).not.toHaveProperty('error');
    expect(mocks.alarm?.scheduledTime).toBe(_nextWeeklyBackupAt(Date.now()));
  });

  it('rechecks the same download after a temporary search failure', async () => {
    mocks.meta.set('weeklyBackupNextAt', 0);
    mocks.search.mockRejectedValueOnce(new Error('offline'));
    await expect(ensureWeeklyBackup()).rejects.toThrow('offline');
    expect(mocks.meta.has('weeklyBackupLastAt')).toBe(false);
    expect(mocks.alarm?.scheduledTime).toBeGreaterThan(Date.now());
    await ensureWeeklyBackup();
    expect(mocks.download).toHaveBeenCalledOnce();
    expect(mocks.meta.has('weeklyBackupLastAt')).toBe(true);
  });
});
