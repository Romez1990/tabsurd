import { describe, expect, it } from 'vitest';
import { folderBranch, folderTrail, ROOT_FOLDER_ID } from './folders';

const folders = [
  { id: 'a', parentId: ROOT_FOLDER_ID, name: 'Первая' },
  { id: 'b', parentId: 'a', name: 'Музыка' },
  { id: 'c', parentId: 'b', name: 'Сохранённое' },
  { id: 'd', parentId: ROOT_FOLDER_ID, name: 'Музыка' },
];

describe('folderBranch', () => {
  it('includes all descendants of the selected folder and excludes its neighbors', () => {
    expect([...folderBranch(folders, 'a')]).toEqual(['a', 'b', 'c']);
  });

  it('includes every folder when the root is selected', () => {
    expect(folderBranch(folders, ROOT_FOLDER_ID).size).toBe(folders.length + 1);
  });
});

describe('folderTrail', () => {
  it('uses the entire path to distinguish matching names across branches', () => {
    expect(folderTrail(folders, 'c').map((folder) => folder.name)).toEqual(['Первая', 'Музыка', 'Сохранённое']);
    expect(folderTrail(folders, 'd').map((folder) => folder.name)).toEqual(['Музыка']);
  });
});
