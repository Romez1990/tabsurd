import { describe, expect, it } from 'vitest';
import { buildTree, folderState, type ReasonOf, selectable, type TreeFile, toggleFile, toggleFolder } from './tree';

const file = (path: string, in_files = true, censored = false): TreeFile => ({ path, in_files, censored });
const indexed: ReasonOf = (f) => (f.in_files ? null : 'Файла нет в базе: нужна индексация');

describe('the folder tree', () => {
  const root = 'E:\\Videos\\Model';
  const tree = buildTree(root, [
    file('E:\\Videos\\Model\\b.mp4'),
    file('E:\\Videos\\Model\\Hot\\z.mp4'),
    file('E:\\Videos\\Model\\Hot\\a.mp4', false),
    file('E:\\Videos\\Model\\A.mp4'),
    file('E:\\Videos\\Model\\Hot\\Deep\\c.mp4'),
  ]);

  it('puts the files into their folders, by name', () => {
    expect(tree.files.map((f) => f.path)).toEqual(['E:\\Videos\\Model\\A.mp4', 'E:\\Videos\\Model\\b.mp4']);
    const [hot] = tree.folders;
    expect(hot?.path).toBe('E:\\Videos\\Model\\Hot');
    expect(hot?.files.map((f) => f.path)).toEqual(['E:\\Videos\\Model\\Hot\\a.mp4', 'E:\\Videos\\Model\\Hot\\z.mp4']);
    expect(hot?.folders[0]?.name).toBe('Deep');
  });

  it('a folder box checks and unchecks every file inside it, past those that cannot be checked', () => {
    const all = new Set(selectable(tree, indexed));
    expect(all.size).toBe(4);
    const [hot] = tree.folders;
    if (!hot) throw new Error('no folder');
    expect(folderState(hot, all, indexed)).toBe('all');
    const off = toggleFolder(hot, all, indexed);
    expect([...off]).toEqual(['E:\\Videos\\Model\\A.mp4', 'E:\\Videos\\Model\\b.mp4']);
    expect(folderState(tree, off, indexed)).toBe('some');
    const one = toggleFile('E:\\Videos\\Model\\Hot\\z.mp4', off);
    expect(folderState(hot, one, indexed)).toBe('some');
    expect(folderState(hot, toggleFolder(hot, one, indexed), indexed)).toBe('all');
  });
});
