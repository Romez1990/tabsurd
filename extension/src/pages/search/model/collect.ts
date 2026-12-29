import { listClosedTabs } from '@/entities/closed-tab';
import { isLiveTab, listSaved } from '@/entities/saved';
import { listHistory } from '@/entities/snapshot';
import type { QueueStart } from '@/entities/watch';
import { type LocalServiceSchemas, localServiceClient, serviceOrigin } from '@/shared/api';
import { browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { type Condition, errorText, matches, relevance, type SearchDoc, type SearchSource } from '@/shared/lib';

/** Search sources (docs/extension/pages/search.md, section 1). */
export type Source = SearchSource;

export const SOURCE_TITLES: Record<Source, string> = {
  open: 'Открытые вкладки',
  saved: 'Сохранённые вкладки',
  archive: 'Архив',
  closed: 'Недавно закрытые',
  snapshot: 'Снимки окон',
};

export const DEFAULT_SOURCES: Source[] = ['open', 'saved', 'archive'];

export type Found =
  | {
      source: 'open';
      key: string;
      title: string;
      url: string;
      date: number;
      rank: number;
      tabId: number;
      windowId: number;
    }
  | {
      source: 'saved';
      key: string;
      title: string;
      url: string;
      date: number;
      rank: number;
      savedId: string;
      /** Place of the tab in the record. */
      tabIndex: number;
      group: string;
    }
  | { source: 'closed' | 'snapshot'; key: string; title: string; url: string; date: number; rank: number }
  | {
      source: 'archive';
      key: string;
      title: string;
      path: string;
      date: number;
      rank: number;
      fileId: number;
      shortcuts: string[];
      /** Numbers taken when the video was downloaded; null when the site gave none. */
      viewCount: number | null;
      likeCount: number | null;
      popularity: number | null;
      /** The interest with sympathy for all time; null for a video never watched (search.md, section 3). */
      interest: number | null;
      /** The video in the viewing statistics: its watch map and VLC with the play queue. */
      videoId: number | null;
      lengthSeconds: number | null;
      /** Where VLC goes on from this video: the same search, from its place (vlc_tracking.md, section 3). */
      queue: QueueStart;
      /** The full address of the cover for `<img src>`, signed by the service. */
      thumbnailUrl: string;
      /** The page the video was downloaded from; none for a video not downloaded by the downloader. */
      pageUrl: string | null;
    };

export type Sort = 'relevance' | 'date' | 'interest' | 'views' | 'likes' | 'popularity';
export type Direction = 'desc' | 'asc';

/** Sorts by the numbers of a downloaded video; only the archive has them. */
export const NUMBER_SORTS: readonly Sort[] = ['views', 'likes', 'popularity'];

/** The tree of "show everything" (docs/extension/pages/search.md, section 2): an AND without items. */
export const EVERYTHING: Condition = { op: 'and', items: [] };

export interface ResultPage {
  items: Found[];
  total: number;
}

export type SearchLoader = (request: { offset: number; page_size: number }, signal: AbortSignal) => Promise<ResultPage>;

/** Collect browser rows once. Each search owns its archive prefix. */
export async function search(
  query: Condition,
  sources: readonly Source[],
  sort: Sort,
  direction: Direction,
  text: string,
  onArchiveError: (message: string) => void,
): Promise<SearchLoader> {
  const collectors: Partial<Record<Source, (q: Condition) => Promise<Found[]>>> = {
    open: openTabs,
    saved: savedTabs,
    closed: closedTabs,
    snapshot: snapshotTabs,
  };
  const local = await Promise.all(sources.filter((s) => collectors[s]).map((s) => collectors[s]!(query)));
  const compare = comparator(sort, direction);
  const rows = local.flat().sort(compare);
  if (!sources.includes('archive'))
    return async ({ offset, page_size }) => ({ items: rows.slice(offset, offset + page_size), total: rows.length });
  const read: SearchLoader = (request, signal) =>
    archive(query, sort, direction, queuePage(text, sort), request, signal);
  if (!rows.length) return read;
  return mixedPages(rows, compare, async (request, signal) => {
    try {
      return await read(request, signal);
    } catch (error) {
      signal.throwIfAborted();
      onArchiveError(errorText(error));
      return { items: [], total: request.offset };
    }
  });
}

/** The number a sort looks at; null for a row that has none (a tab, a video without numbers). */
function numberOf(found: Found, sort: Sort): number | null {
  if (found.source !== 'archive') return null;
  if (sort === 'interest') return found.interest;
  return sort === 'views' ? found.viewCount : sort === 'likes' ? found.likeCount : found.popularity;
}

/** Rows without the numbers of a number sort go last at any direction, by relevance. */
export function comparator(sort: Sort, direction: Direction): (a: Found, b: Found) => number {
  const sign = direction === 'asc' ? -1 : 1;
  const byRelevance = (a: Found, b: Found) => b.rank - a.rank || b.date - a.date;
  if (sort === 'interest' || NUMBER_SORTS.includes(sort)) {
    return (a, b) => {
      const x = numberOf(a, sort);
      const y = numberOf(b, sort);
      if (x === null || y === null) return x === y ? byRelevance(a, b) : x === null ? 1 : -1;
      return sign * (y - x) || b.date - a.date;
    };
  }
  return sort === 'date' ? (a, b) => sign * (b.date - a.date) : (a, b) => sign * byRelevance(a, b);
}

async function openTabs(query: Condition): Promise<Found[]> {
  const tabs = await browser.tabs.query({});
  return tabs
    .filter((tab) => tab.id !== undefined && matches(query, tabDoc('open', tab.title ?? '', tab.url ?? '')))
    .map((tab) => ({
      source: 'open' as const,
      key: `open:${tab.id}`,
      title: tab.title ?? tab.url ?? '',
      url: tab.url ?? '',
      date: tab.lastAccessed ?? 0,
      rank: relevance(query, { name: tab.title ?? '' }),
      tabId: tab.id!,
      windowId: tab.windowId,
    }));
}

function tabDoc(source: Source, title: string, url: string, group?: string): SearchDoc {
  return { source, name: title, path: url, group };
}

async function savedTabs(query: Condition): Promise<Found[]> {
  const found: Found[] = [];
  for (const item of await listSaved()) {
    item.window.tabs.forEach((tab, index) => {
      if (!isLiveTab(tab)) return;
      const group = tab.group >= 0 ? (item.window.groups[tab.group]?.title ?? '') : item.title;
      const doc = tabDoc('saved', tab.title, tab.url, group);
      if (!matches(query, doc)) return;
      found.push({
        source: 'saved',
        key: `saved:${item.id}:${index}`,
        title: tab.title || tab.url,
        url: tab.url,
        date: item.savedAt,
        rank: relevance(query, doc),
        savedId: item.id,
        tabIndex: index,
        group,
      });
    });
  }
  return found;
}

async function closedTabs(query: Condition): Promise<Found[]> {
  return (await listClosedTabs())
    .filter((tab) => matches(query, tabDoc('closed', tab.title, tab.url)))
    .map((tab) => ({
      source: 'closed' as const,
      key: `closed:${tab.id}`,
      title: tab.title || tab.url,
      url: tab.url,
      date: tab.closedAt,
      rank: relevance(query, { name: tab.title }),
    }));
}

async function snapshotTabs(query: Condition): Promise<Found[]> {
  // The same tab is in many snapshots: it is shown once, with the date of the latest snapshot.
  const byUrl = new Map<string, Found>();
  for (const snapshot of await listHistory()) {
    for (const window of snapshot.windows) {
      for (const tab of window.tabs) {
        if (byUrl.has(tab.url) || !matches(query, tabDoc('snapshot', tab.title, tab.url))) continue;
        byUrl.set(tab.url, {
          source: 'snapshot',
          key: `snapshot:${tab.url}`,
          title: tab.title || tab.url,
          url: tab.url,
          date: snapshot.takenAt,
          rank: relevance(query, { name: tab.title }),
        });
      }
    }
  }
  return [...byUrl.values()];
}

async function archive(
  query: Condition,
  sort: Sort,
  direction: Direction,
  page: string,
  { offset, page_size }: { offset: number; page_size: number },
  signal: AbortSignal,
): Promise<ResultPage> {
  const { localServicePort, localServiceKey } = await getSettings();
  const client = localServiceClient(localServicePort, localServiceKey);
  const origin = serviceOrigin(localServicePort);
  // The play queue asks the service the same search with a moved offset (vlc_tracking.md, section 3).
  const request = {
    op: 'search' as const,
    query: query as LocalServiceSchemas['SearchRequest']['query'],
    sort,
    direction,
    page_size,
  };
  const found: Found[] = [];

  const { data, error } = await client.POST('/api/files/search', {
    signal,
    body: { query: request.query, sort, direction, page: Math.floor(offset / page_size), page_size },
  });
  if (!data) throw new Error(`Архив не ответил: ${JSON.stringify(error)}`);

  for (const video of data.videos) {
    const name = fileName(video.path);
    found.push({
      source: 'archive',
      key: `archive:${video.id}`,
      // The name without the moment labels (tidy-reel/docs/hot_moments.md, section 1).
      title: video.title,
      path: video.path,
      date: Math.floor(video.modified_at_ns / 1e6),
      rank: relevance(query, { name }),
      fileId: video.id,
      shortcuts: video.shortcuts,
      viewCount: video.view_count ?? null,
      likeCount: video.like_count ?? null,
      popularity: video.popularity ?? null,
      interest: video.interest ?? null,
      videoId: video.video_id ?? null,
      lengthSeconds: video.length_seconds ?? null,
      queue: { page, request, offset: offset + found.length },
      thumbnailUrl: `${origin}${video.thumbnail_url}`,
      pageUrl: video.page_url ?? null,
    });
  }
  return { items: found, total: data.total };
}

const SORT_NAMES: Record<Sort, string> = {
  relevance: 'по совпадению',
  date: 'по дате',
  interest: 'по интересу',
  views: 'по просмотрам',
  likes: 'по лайкам',
  popularity: 'по популярности',
};

/** Where the play queue is from, as the player shows it: "Поиск: «Training», по интересу". */
export function queuePage(text: string, sort: Sort): string {
  const query = text.trim();
  return query ? `Поиск: «${query}», ${SORT_NAMES[sort]}` : `Поиск: всё, ${SORT_NAMES[sort]}`;
}

/** File name from an archive path. */
export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/**
 * Merge sorted streams only up to the requested boundary. A browser row
 * wins ties. Keep the unconsumed portion for the next page.
 */
export function mixedPages(local: Found[], compare: (a: Found, b: Found) => number, read: SearchLoader): SearchLoader {
  let total: number | undefined;
  let consumed = 0;
  let localIndex = 0;
  let buffer: Found[] = [];
  let cursor = 0;
  let size = 0;
  const merged: Found[] = [];
  return async ({ offset, page_size }, signal) => {
    if (size !== page_size) {
      size = page_size;
      total = undefined;
      consumed = 0;
      localIndex = 0;
      cursor = 0;
      buffer = [];
      merged.length = 0;
    }
    const end = offset + page_size;
    while (merged.length < end) {
      if (cursor === buffer.length && (total === undefined || consumed < total)) {
        const next = await read({ offset: consumed, page_size }, signal);
        signal.throwIfAborted();
        buffer = next.items;
        cursor = 0;
        total = buffer.length ? next.total : consumed;
      }
      const tab = local[localIndex];
      const video = buffer[cursor];
      if (tab && (!video || compare(tab, video) <= 0)) {
        merged.push(tab);
        localIndex++;
      } else if (video) {
        merged.push(video);
        cursor++;
        consumed++;
      } else break;
    }
    return { items: merged.slice(offset, end), total: local.length + (total ?? 0) };
  };
}
