import { describe, expect, it } from 'vitest';
import { parseSavedFile, parseSavedItems } from './transfer';
import type { SavedItem } from './types';

const item: SavedItem = {
  id: 'a',
  kind: 'group',
  title: 'Работа',
  savedAt: 1,
  reason: 'manual',
  window: {
    uid: 'w',
    focused: false,
    state: 'normal',
    groups: [{ title: 'Работа', color: 'blue', collapsed: false }],
    tabs: [{ url: 'https://example.com/', title: 'Пример', pinned: false, active: true, group: 0 }],
  },
};

describe('saved records of a file', () => {
  it('reads an old export of "Saved" without losses', () => {
    expect(parseSavedFile({ format: 'tabsurd-saved', version: 1, exportedAt: 5, items: [item] })).toEqual([item]);
  });

  it('preserves a portable folder path', () => {
    const nested = { ...item, folderPath: ['Travel', 'Ideas'] };
    expect(parseSavedItems([nested])).toEqual([nested]);
  });

  it.each([[''], ['   '], [42]])('rejects invalid folder paths %j', (folderPath) => {
    expect(() => parseSavedItems([{ ...item, folderPath: [folderPath] }])).toThrow('Запись 1 испорчена');
  });

  it('returns null for another format and rejects another version and a broken record', () => {
    expect(parseSavedFile({ items: [] })).toBeNull();
    expect(() => parseSavedFile({ format: 'tabsurd-saved', version: 2, items: [] })).toThrow('Неизвестная версия');
    const broken = { ...item, window: { ...item.window, tabs: [{ ...item.window.tabs[0]!, group: 3 }] } };
    expect(() => parseSavedItems([item, broken])).toThrow('Запись 2 испорчена');
    expect(() => parseSavedItems({})).toThrow('В файле нет списка записей');
  });
});

describe('import from BetterOneTab and SupaTabs', () => {
  it('BetterOneTab: name from the file or empty, time from the file, no color, empty tabs skipped', () => {
    const file = [
      {
        title: 'Музыка',
        time: 100,
        tabs: [
          { url: 'https://a/', title: 'A' },
          { url: 'chrome://newtab/', title: 'New Tab' },
        ],
      },
      { title: '', time: 200, tabs: [{ url: 'https://b/', title: 'B' }] },
      { title: 'Пустая', time: 300, tabs: [{ url: 'chrome://newtab/', title: '' }] },
    ];
    const items = parseSavedFile(file) ?? [];
    expect(items.map((i) => [i.title, i.savedAt, i.window.tabs.map((t) => t.url), i.window.groups])).toEqual([
      ['Музыка', 100, ['https://a/'], [{ title: 'Музыка', color: '', collapsed: false }]],
      ['', 200, ['https://b/'], [{ title: '', color: '', collapsed: false }]],
    ]);
  });

  it('gives the same record ids on a repeated import and different ids to different groups', () => {
    const file = [
      { title: '', time: 1, tabs: [{ url: 'https://a/', title: '' }] },
      { title: '', time: 2, tabs: [{ url: 'https://a/', title: '' }] },
    ];
    const ids = (parseSavedFile(file) ?? []).map((i) => i.id);
    expect((parseSavedFile(file) ?? []).map((i) => i.id)).toEqual(ids);
    expect(new Set(ids).size).toBe(2);
  });

  it('SupaTabs: groups in workspace order, tabs by tabIds, no color', () => {
    const file = {
      groups: {
        g2: { title: '', date: 20, color: 'green', tabIds: ['t2'] },
        g1: { title: 'Первая', date: 10, tabIds: ['t1', 't3'] },
      },
      tabs: {
        t1: { url: 'https://1/', title: '1' },
        t2: { url: 'https://2/', title: '2' },
        t3: { url: 'chrome://newtab/', title: '' },
      },
      workspaces: { w: { groupOrder: ['g1', 'g2'] } },
    };
    expect(
      (parseSavedFile(file) ?? []).map((i) => [
        i.title,
        i.savedAt,
        i.window.tabs.map((t) => t.url),
        i.window.groups[0]?.color,
      ]),
    ).toEqual([
      ['Первая', 10, ['https://1/'], ''],
      ['', 20, ['https://2/'], ''],
    ]);
  });
});
