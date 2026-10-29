import { describe, expect, it } from 'vitest';
import type { RedownloadFile } from '@/entities/download';
import { applyMatch, initialRows, readyItems, withoutLink } from './rows';

function file(path: string, urls: [string, boolean][] = [], notInFiles = false, censored = false): RedownloadFile {
  return {
    path,
    not_in_files: notInFiles,
    censored,
    reuploads: urls.map(([url, main]) => ({ site: 'YouTube', video_id: url, url, main })),
  };
}

describe('redownload rows', () => {
  it('chooses the main reupload at once and leaves the link empty without reuploads', () => {
    const rows = initialRows([
      file('a', [
        ['https://y/1', false],
        ['https://y/2', true],
      ]),
      file('b'),
    ]);
    expect(rows.map((row) => row.url)).toEqual(['https://y/2', '']);
  });

  it('waits for every row to have an address and leaves out what cannot go', () => {
    const rows = initialRows([
      file('a', [['https://y/1', true]]),
      file('b'),
      file('c', [], true),
      file('d', [], false, true),
    ]);
    expect(readyItems(rows)).toBeNull();
    rows[1]!.url = ' https://y/b ';
    expect(readyItems(rows)).toEqual([
      { path: 'a', url: 'https://y/1' },
      { path: 'b', url: 'https://y/b' },
    ]);
  });

  it('the search fills one found link and offers the similar ones, rows with a link stay', () => {
    const rows = initialRows([file('a', [['https://y/1', true]]), file('b'), file('c')]);
    expect(withoutLink(rows)).toEqual(['b', 'c']);
    const candidate = { url: 'https://y/c1', title: 'C one' };
    const next = applyMatch(rows, {
      files: [
        { path: 'a', url: 'https://other', candidates: [] },
        { path: 'b', url: 'https://y/b', candidates: [] },
        { path: 'c', candidates: [candidate] },
      ],
      errors: [],
    });
    expect(next.map((row) => row.url)).toEqual(['https://y/1', 'https://y/b', '']);
    expect(next[2]?.candidates).toEqual([candidate]);
  });
});
