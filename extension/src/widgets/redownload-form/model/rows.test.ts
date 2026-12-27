import { describe, expect, it } from 'vitest';
import type { RedownloadFile } from '@/entities/download';
import {
  applyMatch,
  finishPreview,
  initialRows,
  needsLinkPreview,
  readyItems,
  sitePreview,
  withLink,
  withoutLink,
} from './rows';

function file(
  path: string,
  urls: [string, boolean][] = [],
  notInFiles = false,
  censored = false,
  frame = false,
): RedownloadFile {
  return {
    path,
    error: notInFiles ? 'Файл не найден' : null,
    has_thumbnail_frame: frame,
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

  it('sends the thumbnail choice only for a file with a chosen frame, the frame at first', () => {
    const rows = initialRows([
      file('a', [['https://y/1', true]], false, false, true),
      file('b', [['https://y/2', true]]),
    ]);
    expect(readyItems(rows)).toEqual([
      { path: 'a', url: 'https://y/1', thumbnail: 'frame' },
      { path: 'b', url: 'https://y/2' },
    ]);
    rows[0]!.thumbnail = 'site';
    expect(readyItems(rows)?.[0]?.thumbnail).toBe('site');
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

  it('a typed link of a file with a chosen frame asks the site for its preview, a picked one brings it', () => {
    const [row] = initialRows([file('a', [], false, false, true)]);
    expect(needsLinkPreview(row!)).toBe(false); // no link yet
    const typed = withLink(row!, 'https://y/typed');
    expect(needsLinkPreview(typed)).toBe(true);
    const offered = { ...row!, candidates: [{ url: 'https://y/c', title: 'C', thumbnail_url: 'https://i/c.jpg' }] };
    const picked = withLink(offered, 'https://y/c');
    expect(sitePreview(picked)).toBe('https://i/c.jpg');
    expect(needsLinkPreview(picked)).toBe(false);
  });

  it('a found link brings the preview of the channel', () => {
    const rows = initialRows([file('a', [], false, false, true)]);
    const [found] = applyMatch(rows, {
      files: [{ path: 'a', url: 'https://y/a', candidates: [], thumbnail_url: 'https://i/a.jpg' }],
      errors: [],
    });
    expect(sitePreview(found!)).toBe('https://i/a.jpg');
  });
});

it('ignores old preview failures and successes after selecting the same file and URL again', () => {
  const request = Symbol();
  const [row] = initialRows([file('sample.mp4')]);
  if (!row) throw new Error('missing row');
  const original = { ...row, url: 'https://example.test/a', previewRequest: request };
  const changed = withLink(withLink(original, 'other'), original.url);
  const newer = { ...original, previewRequest: Symbol() };
  for (const current of [changed, newer, { ...row, url: original.url }]) {
    expect(finishPreview([current], request, null, 'late')).toEqual([current]);
    expect(finishPreview([current], request, 'late')).toEqual([current]);
  }
  expect(finishPreview([original], request, null, 'failed')?.[0]?.previewError).toBe('failed');
});
