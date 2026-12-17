import { describe, expect, it } from 'vitest';
import type { SavedItem } from '@/entities/saved';
import { BACKUP_SECTIONS as ALL_SECTIONS } from './backup-file';
import { chooseFromFiles, countSections, isFullExport, type ReadFile, savedOfFiles } from './import-plan';

const item = (id: string): SavedItem => ({
  id,
  kind: 'group',
  title: id,
  savedAt: 1,
  reason: 'manual',
  window: { uid: 'w', focused: false, state: 'normal', groups: [], tabs: [] },
});

const files: ReadFile[] = [
  {
    name: 'one.json',
    backup: { saved: [item('a'), item('b')], settings: { sync: { n: 1 }, local: {} }, searchHistory: [] },
  },
  {
    name: 'two.json',
    backup: {
      saved: [item('b'), item('c')],
      settings: { sync: { n: 2 }, local: {} },
      history: { snapshots: [{ takenAt: 1, windows: [] }], closedTabs: [] },
    },
  },
];

describe('import plan', () => {
  it('lists saved records of all files once, with the first file they are in', () => {
    expect(savedOfFiles(files).map((s) => [s.item.id, s.fileName])).toEqual([
      ['a', 'one.json'],
      ['b', 'one.json'],
      ['c', 'two.json'],
    ]);
  });

  it('counts only the sections that are in the files', () => {
    expect(countSections(files)).toEqual(
      new Map([
        ['saved', 3],
        ['settings', 1],
        ['history', 1],
        ['searchHistory', 0],
      ]),
    );
    expect(countSections([{ name: 'x', backup: { saved: [] } }])).toEqual(new Map([['saved', 0]]));
  });

  it('takes the marked records, the settings of the last file and leaves out unmarked sections', () => {
    const chosen = chooseFromFiles(files, { sections: new Set(['saved', 'settings']), savedIds: new Set(['a', 'c']) });
    expect(chosen.saved?.map((i) => i.id)).toEqual(['a', 'c']);
    expect(chosen.settings?.sync).toEqual({ n: 2 });
    expect(chosen.history).toBeUndefined();
    expect(chosen.searchHistory).toBeUndefined();
  });
});

it('requires every section and saved record for a full manual backup', () => {
  const items = [{ id: 'a' }];
  const sections = new Set(ALL_SECTIONS);
  const savedIds = new Set(['a']);
  expect(isFullExport({ sections, savedIds }, items)).toBe(true);
  expect(isFullExport({ sections, savedIds: new Set() }, items)).toBe(false);
  sections.delete('history');
  expect(isFullExport({ sections, savedIds }, items)).toBe(false);
});
