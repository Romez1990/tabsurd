import { browser } from '@/shared/browser';
import { mergeHistory, remember, type SearchQuery } from '../model/similar';

/**
 * Search query history (docs/extension/pages/search.md, section 2.1). Until there is a sync server,
 * it lives only on this computer, in `storage.local`; all of it is kept.
 */
export const SEARCH_HISTORY_KEY = 'searchHistory';

export async function rememberSearch(query: string): Promise<SearchQuery[]> {
  const history = remember(await listSearchHistory(), query, Date.now());
  await browser.storage.local.set({ [SEARCH_HISTORY_KEY]: history });
  return history;
}

export async function listSearchHistory(): Promise<SearchQuery[]> {
  const stored = await browser.storage.local.get(SEARCH_HISTORY_KEY);
  return (stored[SEARCH_HISTORY_KEY] as SearchQuery[] | undefined) ?? [];
}

export async function forgetSearch(query: string): Promise<SearchQuery[]> {
  const history = (await listSearchHistory()).filter((item) => item.query !== query);
  await browser.storage.local.set({ [SEARCH_HISTORY_KEY]: history });
  return history;
}

/** Merges the queries of a backup into the history (docs/extension/pages/settings.md, section 8). */
export async function importSearchHistory(
  incoming: readonly SearchQuery[],
): Promise<{ added: number; skipped: number }> {
  const history = await listSearchHistory();
  const merged = mergeHistory(history, incoming);
  await browser.storage.local.set({ [SEARCH_HISTORY_KEY]: merged });
  const added = merged.length - history.length;
  return { added, skipped: incoming.length - added };
}
