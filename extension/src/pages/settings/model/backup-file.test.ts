import { describe, expect, it } from 'vitest';
import { type Backup, backupFileName, parseBackupFile, toBackupFile } from './backup-file';

const saved = {
  id: 'a',
  kind: 'group',
  title: 'Работа',
  savedAt: 1,
  reason: 'manual',
  window: { uid: 'w', focused: false, state: 'normal', groups: [], tabs: [] },
} as const;

const backup: Backup = {
  saved: [structuredClone(saved) as unknown as NonNullable<Backup['saved']>[number]],
  settings: { sync: { settings: { listView: 'grid' } }, local: { localSettings: { localServicePort: 1 } } },
  history: { snapshots: [{ takenAt: 3, windows: [] }], closedTabs: [{ url: 'https://a/', title: 'A', closedAt: 4 }] },
  searchHistory: [{ query: 'кот', usedAt: 5, count: 2 }],
};

describe('parseBackupFile', () => {
  it('reads a backup back without losses', () => {
    expect(parseBackupFile(JSON.stringify(toBackupFile(backup, 9)))).toEqual(backup);
  });

  it('keeps only the exported sections', () => {
    expect(parseBackupFile(JSON.stringify(toBackupFile({ searchHistory: [] })))).toEqual({ searchHistory: [] });
  });

  it('reads "Saved" of other formats, with a byte order mark too', () => {
    const file = `\uFEFF${JSON.stringify([{ title: 'Т', time: 1, tabs: [{ url: 'https://a/', title: 'A' }] }])}`;
    expect(parseBackupFile(file).saved?.map((i) => i.title)).toEqual(['Т']);
  });

  it.each([
    ['не json', 'Это не файл JSON'],
    ['{"items":[]}', 'Это не файл экспорта Tabsurd, BetterOneTab или SupaTabs'],
    ['{"format":"tabsurd","version":2}', 'Неизвестная версия формата: 2'],
    ['{"format":"tabsurd","version":1,"settings":{"sync":{}}}', 'Настройки в файле испорчены'],
    ['{"format":"tabsurd","version":1,"history":{"snapshots":[{}],"closedTabs":[]}}', 'История окон в файле испорчена'],
    ['{"format":"tabsurd","version":1,"searchHistory":[{"query":1}]}', 'История поиска в файле испорчена'],
    ['{"format":"tabsurd","version":1,"saved":[{}]}', 'Запись 1 испорчена'],
  ])('rejects %s', (text, message) => {
    expect(() => parseBackupFile(text)).toThrow(message);
  });

  it('names the file with the date', () => {
    expect(backupFileName(new Date(2026, 10, 9).getTime())).toBe('tabsurd-2026-11-09.json');
  });
});
