import { describe, expect, it } from 'vitest';
import type { RedownloadFile } from '@/entities/download';
import { initialRows, readyItems } from './rows';

function file(path: string, urls: [string, boolean][] = [], notInFiles = false): RedownloadFile {
  return {
    path,
    not_in_files: notInFiles,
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

  it('waits for every row to have an address and leaves out the files the database does not know', () => {
    const rows = initialRows([file('a', [['https://y/1', true]]), file('b'), file('c', [], true)]);
    expect(readyItems(rows)).toBeNull();
    rows[1]!.url = ' https://y/b ';
    expect(readyItems(rows)).toEqual([
      { path: 'a', url: 'https://y/1' },
      { path: 'b', url: 'https://y/b' },
    ]);
  });
});
