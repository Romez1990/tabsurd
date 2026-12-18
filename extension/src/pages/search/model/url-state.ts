import { SEARCH_SOURCES } from '@/shared/lib';
import { DEFAULT_SOURCES, type Direction, NUMBER_SORTS, type Sort, type Source } from './collect';

/**
 * Search in the page address (docs/extension/pages/search.md, section 4): the run query, the "where to search"
 * checkboxes, sorting, its direction and page number, only what differs from the defaults.
 */
export interface SearchState {
  /** The run query; an empty text is "show everything", null is no search at all. */
  query: string | null;
  sources: Source[];
  sort: Sort;
  direction: Direction;
  page: number;
}

export const EMPTY_STATE: SearchState = {
  query: null,
  sources: DEFAULT_SOURCES,
  sort: 'relevance',
  direction: 'desc',
  page: 1,
};

const SORTS: readonly Sort[] = ['relevance', 'date', 'interest', ...NUMBER_SORTS];

export function readState(search: string): SearchState {
  const params = new URLSearchParams(search);
  const sources = params.get('in');
  const page = Number(params.get('page'));
  const sort = params.get('sort');
  return {
    query: params.size ? (params.get('q') ?? '') : null,
    sources: sources === null ? DEFAULT_SOURCES : SEARCH_SOURCES.filter((s) => sources.split(',').includes(s)),
    sort: SORTS.find((s) => s === sort) ?? 'relevance',
    direction: params.get('dir') === 'asc' ? 'asc' : 'desc',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeState(state: SearchState): string {
  const params = new URLSearchParams();
  if (state.query !== null) params.set('q', state.query);
  if (!sameSources(state.sources, DEFAULT_SOURCES))
    params.set('in', SEARCH_SOURCES.filter((s) => state.sources.includes(s)).join(','));
  if (state.sort !== 'relevance') params.set('sort', state.sort);
  if (state.direction !== 'desc') params.set('dir', state.direction);
  if (state.page > 1) params.set('page', String(state.page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

/**
 * The sort that can really run: an empty query has nothing to match, so "by relevance" becomes "by date";
 * the sorts by numbers need the archive.
 */
export function fitSort(sort: Sort, query: string | null, archive: boolean): Sort {
  const fitted = NUMBER_SORTS.includes(sort) && !archive ? 'relevance' : sort;
  return fitted === 'relevance' && query !== null && query.trim() === '' ? 'date' : fitted;
}

function sameSources(a: readonly Source[], b: readonly Source[]): boolean {
  return a.length === b.length && a.every((s) => b.includes(s));
}
