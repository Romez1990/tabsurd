import { describe, expect, it } from 'vitest';
import type { FolderHint, LibraryRoot } from '@/entities/download';
import {
  absolutePath,
  fixTypedPath,
  folderInside,
  insidePath,
  libraryPath,
  newNameProblem,
  PathKnowledge,
} from './model-path';

const ROOTS: LibraryRoot[] = [
  { name: 'R lang T', path: 'E:\\Videos\\R lang T' },
  { name: 'R lang', path: 'E:\\Videos\\R lang' },
];
const MODEL = 'E:\\Videos\\R lang T\\Dance\\Alice';

function hint(name: string, exists: boolean): FolderHint {
  return { name, path: name, exists, count: null };
}

describe('libraryPath and absolutePath', () => {
  it('writes a folder from the name of its library', () => {
    expect(libraryPath(MODEL, ROOTS)).toBe('R lang T/Dance/Alice');
    expect(libraryPath('E:\\Videos\\R lang T', ROOTS)).toBe('R lang T');
    expect(libraryPath('D:\\Other\\x', ROOTS)).toBe('D:/Other/x');
  });

  it('does not take a library whose name only starts the same', () => {
    expect(libraryPath('E:\\Videos\\R lang T2\\x', ROOTS)).toBe('E:/Videos/R lang T2/x');
  });

  it('turns the shown path back into the full one', () => {
    expect(absolutePath('R lang T/Dance/_Tag', ROOTS)).toBe('E:\\Videos\\R lang T\\Dance\\_Tag');
    expect(absolutePath('r lang/ASMR/', ROOTS)).toBe('E:\\Videos\\R lang\\ASMR');
    expect(absolutePath('Unknown/x', ROOTS)).toBeNull();
  });
});

describe('insidePath and folderInside', () => {
  it('cuts the model off a folder', () => {
    expect(insidePath(MODEL, `${MODEL}\\Naked\\Hot`)).toBe('Naked/Hot');
    expect(insidePath(MODEL, MODEL)).toBe('');
    expect(insidePath(MODEL, 'E:\\Videos\\R lang T\\Dance\\Bob\\New')).toBe('');
  });

  it('puts a written path under the model, an empty one is New', () => {
    expect(folderInside(MODEL, 'Naked/ Hot ')).toBe(`${MODEL}\\Naked\\Hot`);
    expect(folderInside(MODEL, '')).toBe(`${MODEL}\\New`);
  });
});

describe('fixTypedPath', () => {
  const knowledge = new PathKnowledge();
  knowledge.learn([], 'na', [hint('Naked', true)]);

  it('takes the spelling of a known folder, else a capital first letter', () => {
    expect(fixTypedPath('naked/some tag', knowledge)).toBe('Naked/Some tag');
  });

  it('cuts spaces of finished parts but keeps the one being typed', () => {
    expect(fixTypedPath('  naked  /  big  tag ', knowledge)).toBe('Naked/Big tag ');
    expect(fixTypedPath('Naked/', knowledge)).toBe('Naked/');
  });
});

describe('newNameProblem', () => {
  it('flags a forbidden character only in a part that is surely new', () => {
    const knowledge = new PathKnowledge();
    knowledge.learn([], 'Те', []);
    knowledge.learn([], 'Тег_', [hint('Тег_1', true)]);
    expect(newNameProblem('Тест', knowledge)).toContain('Тест');
    expect(newNameProblem('Тег_1', knowledge)).toBeNull();
    expect(newNameProblem('Other', knowledge)).toBeNull();
  });

  it('does not decide when the answer was full of ten hints', () => {
    const knowledge = new PathKnowledge();
    knowledge.learn(
      [],
      'Т',
      Array.from({ length: 10 }, (_, i) => hint(`Т${i}`, true)),
    );
    expect(newNameProblem('Тест', knowledge)).toBeNull();
  });
});
