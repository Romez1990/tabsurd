import { describe, expect, it } from 'vitest';
import { lastModelFolder, recentFolders, rememberFolder, type SessionStore } from './last-folders';

function fakeStore(): SessionStore {
  const data: Record<string, unknown> = {};
  return {
    get: async (key: string) => ({ [key]: data[key] }),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, items);
    },
  } as SessionStore;
}

describe('remembered folders', () => {
  it('keeps the last folder of each model, ignoring the case of the model', async () => {
    const store = fakeStore();
    await rememberFolder('E:\\L\\Dance\\Alice\\Naked', 'E:\\L\\Dance\\Alice', store);
    await rememberFolder('E:\\L\\Dance\\Alice\\Hot', 'e:\\l\\dance\\alice', store);
    expect(await lastModelFolder('E:\\L\\Dance\\Alice', store)).toBe('E:\\L\\Dance\\Alice\\Hot');
    expect(await lastModelFolder('E:\\L\\Dance\\Bob', store)).toBeNull();
  });

  it('keeps seven recent folders without a model, the newest first and without repeats', async () => {
    const store = fakeStore();
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'c'])
      await rememberFolder(`E:\\L\\${name}`, null, store);
    expect(await recentFolders(store)).toEqual(['c', 'h', 'g', 'f', 'e', 'd', 'b'].map((name) => `E:\\L\\${name}`));
    expect(await lastModelFolder('E:\\L\\a', store)).toBeNull();
  });
});
