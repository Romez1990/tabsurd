import { browser } from '@/shared/browser';

/**
 * The last path inside each model and the recent folders without a model live in `storage.session`, not in the
 * service and not in the background script (it falls asleep); a browser restart erases them
 * (docs/extension/pages/downloads.md, section 0).
 */

const KEY = 'tabsurd.lastFolders';
/** How many folders without a model are remembered (docs/extension/pages/downloads.md, section 0). */
const RECENT_LIMIT = 7;

interface Stored {
  /** The last folder of each model, by the model folder in lower case (Windows ignores case). */
  models: Record<string, string>;
  /** Folders without a model, the newest first. */
  recent: string[];
}

export type SessionStore = Pick<typeof browser.storage.session, 'get' | 'set'>;

export async function folderHistory(store: SessionStore = browser.storage.session) {
  const { models, recent } = await read(store);
  return { recent, last: (model: string) => models[modelKey(model)] ?? null };
}

/** The folder the last download of the model went to, or null. */
export async function lastModelFolder(model: string, store: SessionStore = browser.storage.session) {
  return (await read(store)).models[modelKey(model)] ?? null;
}

/** Folders without a model chosen since the browser started, the newest first. */
export async function recentFolders(store: SessionStore = browser.storage.session): Promise<string[]> {
  return (await read(store)).recent;
}

/** Remembers where a download goes: the last folder of its model, or one of the recent folders without a model. */
export async function rememberFolder(
  folder: string,
  model: string | null,
  store: SessionStore = browser.storage.session,
): Promise<void> {
  const stored = await read(store);
  if (model) stored.models[modelKey(model)] = folder;
  else
    stored.recent = [folder, ...stored.recent.filter((item) => item.toLowerCase() !== folder.toLowerCase())].slice(
      0,
      RECENT_LIMIT,
    );
  await store.set({ [KEY]: stored });
}

function modelKey(model: string): string {
  return model.toLowerCase();
}

async function read(store: SessionStore): Promise<Stored> {
  const value = (await store.get(KEY))[KEY] as Partial<Stored> | undefined;
  return { models: value?.models ?? {}, recent: value?.recent ?? [] };
}
