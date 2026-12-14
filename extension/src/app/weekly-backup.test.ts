import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _nextWeeklyBackupAt, ensureWeeklyBackup } from './weekly-backup';

const mocks = vi.hoisted(() => ({
  meta: new Map<string, number>(),
  alarm: null as { scheduledTime: number } | null,
  createFullBackupFile: vi.fn(),
  download: vi.fn(),
  createAlarm: vi.fn(),
}));

vi.mock('@/pages/settings', () => ({ createFullBackupFile: mocks.createFullBackupFile }));
vi.mock('@/shared/db', () => ({
  db: {
    meta: {
      get: async (key: string) => {
        const value = mocks.meta.get(key);
        return value === undefined ? undefined : { key, value };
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
    downloads: { download: mocks.download },
  },
}));

describe('weekly backup', () => {
  beforeEach(() => {
    mocks.meta.clear();
    mocks.alarm = null;
    mocks.createFullBackupFile.mockReset();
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

    await expect(ensureWeeklyBackup()).rejects.toThrow('download failed');

    expect(mocks.alarm?.scheduledTime).toBe(now + 60 * 60 * 1000);
    expect(mocks.meta.get('weeklyBackupNextAt')).toBe(now - 1);
  });
});
