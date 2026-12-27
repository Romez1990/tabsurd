import { describe, expect, it } from 'vitest';
import { buildTree, checkableRows, orderedChildren, queueFileReason, selectable, type TreeFile } from './tree';

const file = (path: string, available = true, modified_ms: number | null = null): TreeFile => ({
  path,
  token: null,
  error: available ? null : 'Файл не найден',
  modified_ms,
  compressed_copy: path.endsWith('_compressed.mp4'),
  censored: false,
});

describe('the folder tree', () => {
  const root = 'E:/Videos/Model';
  const tree = buildTree(
    root,
    [
      file('E:/Videos/Model/b.mp4', true, 3),
      file('E:/Videos/Model/b_compressed.mp4'),
      file('E:/Videos/Model/Hot/z.mp4'),
      file('E:/Videos/Model/Hot/a.mp4', false),
      file('E:/Videos/Model/A.mp4'),
      file('E:/Videos/Model/Hot/Deep/c.mp4'),
      file('E:/Videos/Model/Raw/r.mp4', false),
    ],
    { 'E:/Videos/Model/Hot': 2 },
  );

  it('sorts sibling files and folders by modification time, then by name', () => {
    expect(orderedChildren(tree).map((f) => f.path)).toEqual([
      'E:/Videos/Model/b.mp4',
      'E:/Videos/Model/Hot',
      'E:/Videos/Model/A.mp4',
      'E:/Videos/Model/b_compressed.mp4',
      'E:/Videos/Model/Raw',
    ]);
    const [hot] = tree.folders;
    expect(hot?.path).toBe('E:/Videos/Model/Hot');
    expect(
      hot &&
        orderedChildren(hot)
          .filter((f) => !('folders' in f))
          .map((f) => f.path),
    ).toEqual(['E:/Videos/Model/Hot/a.mp4', 'E:/Videos/Model/Hot/z.mp4']);
    expect(hot?.folders[0]?.name).toBe('Deep');
  });

  it('keeps only the files that can be checked', () => {
    expect(selectable(tree, queueFileReason)).toHaveLength(4);
  });

  it('lists the shown rows top to bottom, a folder standing for its files to check', () => {
    const rows = checkableRows(tree, new Set(['E:/Videos/Model/Hot']), queueFileReason);
    expect([...rows.keys()]).toEqual([
      'E:/Videos/Model/b.mp4',
      'E:/Videos/Model/Hot',
      'E:/Videos/Model/Hot/Deep',
      'E:/Videos/Model/Hot/z.mp4',
      'E:/Videos/Model/A.mp4',
    ]);
    expect(rows.get('E:/Videos/Model/Hot')).toEqual(['E:/Videos/Model/Hot/Deep/c.mp4', 'E:/Videos/Model/Hot/z.mp4']);
  });

  it('skips the inside of a closed folder', () => {
    const rows = checkableRows(tree, new Set(), queueFileReason);
    expect([...rows.keys()]).toEqual(['E:/Videos/Model/b.mp4', 'E:/Videos/Model/Hot', 'E:/Videos/Model/A.mp4']);
  });
});
