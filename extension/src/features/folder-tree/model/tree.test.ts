import { describe, expect, it } from 'vitest';
import { buildTree, checkableRows, type ReasonOf, selectable, type TreeFile } from './tree';

const file = (path: string, in_files = true, censored = false): TreeFile => ({ path, in_files, censored });
const indexed: ReasonOf = (f) => (f.in_files ? null : 'Файла нет в базе: нужна индексация');

describe('the folder tree', () => {
  const root = 'E:/Videos/Model';
  const tree = buildTree(root, [
    file('E:/Videos/Model/b.mp4'),
    file('E:/Videos/Model/Hot/z.mp4'),
    file('E:/Videos/Model/Hot/a.mp4', false),
    file('E:/Videos/Model/A.mp4'),
    file('E:/Videos/Model/Hot/Deep/c.mp4'),
    file('E:/Videos/Model/Raw/r.mp4', false),
  ]);

  it('puts the files into their folders, by name', () => {
    expect(tree.files.map((f) => f.path)).toEqual(['E:/Videos/Model/A.mp4', 'E:/Videos/Model/b.mp4']);
    const [hot] = tree.folders;
    expect(hot?.path).toBe('E:/Videos/Model/Hot');
    expect(hot?.files.map((f) => f.path)).toEqual(['E:/Videos/Model/Hot/a.mp4', 'E:/Videos/Model/Hot/z.mp4']);
    expect(hot?.folders[0]?.name).toBe('Deep');
  });

  it('keeps only the files that can be checked', () => {
    expect(selectable(tree, indexed)).toHaveLength(4);
  });

  it('lists the shown rows top to bottom, a folder standing for its files to check', () => {
    const rows = checkableRows(tree, new Set(['E:/Videos/Model/Hot']), indexed);
    expect([...rows.keys()]).toEqual([
      'E:/Videos/Model/Hot',
      'E:/Videos/Model/Hot/Deep',
      'E:/Videos/Model/Hot/z.mp4',
      'E:/Videos/Model/A.mp4',
      'E:/Videos/Model/b.mp4',
    ]);
    expect(rows.get('E:/Videos/Model/Hot')).toEqual(['E:/Videos/Model/Hot/z.mp4', 'E:/Videos/Model/Hot/Deep/c.mp4']);
  });

  it('skips the inside of a closed folder', () => {
    const rows = checkableRows(tree, new Set(), indexed);
    expect([...rows.keys()]).toEqual(['E:/Videos/Model/Hot', 'E:/Videos/Model/A.mp4', 'E:/Videos/Model/b.mp4']);
  });
});
