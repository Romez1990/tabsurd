import { describe, expect, it } from 'vitest';
import type { FolderHint, FolderListing, LibraryRoot } from '@/entities/download';
import {
  absolutePath,
  fixTypedPath,
  folderInside,
  hasNewPart,
  insidePath,
  libraryPath,
  modelOfFolder,
  newNameProblem,
  PathKnowledge,
} from './model-path';

const ROOTS: LibraryRoot[] = [
  { name: 'R lang T', path: 'E:\\Videos\\R lang T' },
  { name: 'R lang', path: 'E:\\Videos\\R lang' },
];
const MODEL = 'E:\\Videos\\R lang T\\Dance\\Alice';

function hint(name: string, exists: boolean): FolderHint {
  return { name, path: name, kind: 'tag', exists, count: null };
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

  it('keeps external folder names when typing and reusing a recent destination', () => {
    const folder = 'D:\\мои видео\\лето  (1)';
    const shown = libraryPath(folder, ROOTS);
    expect(fixTypedPath(shown, new PathKnowledge())).toBe(shown);
    expect(absolutePath(shown, ROOTS)).toBe(folder);
    expect(absolutePath(folder, [])).toBe(folder);
    expect(absolutePath('D:relative', ROOTS)).toBeNull();
  });
});

describe('insidePath and folderInside', () => {
  it('cuts the model off a folder', () => {
    expect(insidePath(MODEL, `${MODEL}\\Naked\\Hot`)).toBe('Naked/Hot');
    expect(insidePath(MODEL, MODEL)).toBe('');
    expect(insidePath(MODEL, 'E:\\Videos\\R lang T\\Dance\\Bob\\New')).toBeNull();
  });

  it('puts a written path under the model, an empty one keeps the root', () => {
    expect(folderInside(MODEL, 'Naked/ Hot ')).toBe(`${MODEL}\\Naked\\Hot`);
    expect(folderInside(MODEL, '')).toBe(MODEL);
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

describe('new folders outside models', () => {
  it('asks a new part to be a tag', () => {
    const knowledge = new PathKnowledge();
    knowledge.learn(['R lang T', 'Dance'], '', [hint('_Cute', true)]);
    expect(newNameProblem('R lang T/Dance/Plain', knowledge, false)).toContain('тег «Plain»');
    expect(newNameProblem('R lang T/Dance/_Тег', knowledge, false)).toContain('«_Тег»');
    expect(newNameProblem('R lang T/Dance/_New tag', knowledge, false)).toBeNull();
    expect(newNameProblem('R lang T/Dance/_Cute', knowledge, false)).toBeNull();
  });

  it('capitalizes a new tag after its underscore and tells that a part is new', () => {
    const knowledge = new PathKnowledge();
    knowledge.learn(['R lang T', 'Dance'], '', [hint('_Cute', true)]);
    expect(fixTypedPath('R lang T/Dance/_jump', knowledge)).toBe('R lang T/Dance/_Jump');
    expect(hasNewPart('R lang T/Dance/_Jump', knowledge)).toBe(true);
    expect(hasNewPart('R lang T/Dance/_Cute', knowledge)).toBe(false);
  });
});

describe('modelOfFolder', () => {
  const DANCE = 'E:\\Videos\\R lang T\\Dance';
  const listings: Record<string, FolderListing> = {
    'E:\\Videos\\R lang T': {
      parent: null,
      folders: [{ name: 'Dance', path: DANCE, kind: 'category' }],
    },
    [DANCE]: {
      parent: 'E:\\Videos\\R lang T',
      folders: [
        { name: 'Alice', path: MODEL, kind: 'model' },
        { name: '_Tag', path: `${DANCE}\\_Tag`, kind: 'tag' },
      ],
    },
  };
  const list = async (path: string) => listings[path] ?? { parent: null, folders: [] };

  it('prefers a known model even when the folder listing misses it', async () => {
    const known = MODEL.toLowerCase();
    expect(await modelOfFolder(MODEL, ROOTS, list, [known])).toBe(known);
    expect(await modelOfFolder(`${MODEL}\\Dance`, ROOTS, list, [known])).toBe(known);
    expect(await modelOfFolder(`${MODEL}2`, ROOTS, list, [known])).toBeNull();
  });

  it('finds the model a folder lies in by the kinds the service lists', async () => {
    expect(await modelOfFolder(`${MODEL}\\Naked`, ROOTS, list)).toBe(MODEL);
    expect(await modelOfFolder(`${DANCE}\\_Tag`, ROOTS, list)).toBeNull();
    expect(await modelOfFolder('D:\\Other', ROOTS, list)).toBeNull();
  });
});
