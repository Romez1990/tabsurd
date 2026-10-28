import type { WatchFilter, WatchKind, WatchOrigin, WatchSource } from '@/entities/watch';
import { DAY } from '@/shared/lib';

/**
 * The tab and the filters of the viewing pages in the address after `#videos` (docs/extension/pages/videos.md),
 * so that a reload keeps them; only what differs from the defaults is written.
 */
export const TABS = ['undownloaded', 'downloaded', 'top', 'channels', 'all', 'me', 'digest'] as const;
export type VideosTab = (typeof TABS)[number];

export const TAB_TITLES: Record<VideosTab, string> = {
  undownloaded: 'Нескачанные',
  downloaded: 'Скачанные',
  top: 'Топ',
  channels: 'Каналы',
  all: 'Все видео',
  me: 'Статистика обо мне',
  digest: 'Итоги',
};

export interface VideosState {
  tab: VideosTab;
  /** Sources of the sessions; empty — both (tidy-reel/docs/Prime Time/vlc_tracking.md, section 5). */
  source: WatchSource[];
  /** Places of the VLC files: only the archive by default. */
  origin: WatchOrigin[];
  kind: WatchKind[];
  /** The period of «Топ», months; 0 — for all time (watch_stats.md, section 5). */
  months: number;
  period: 'week' | 'month';
}

export const DEFAULT_STATE: VideosState = {
  tab: 'undownloaded',
  source: [],
  origin: ['archive'],
  kind: ['view'],
  months: 2,
  period: 'week',
};

const SOURCES: readonly WatchSource[] = ['vlc', 'browser'];
const ORIGINS: readonly WatchOrigin[] = ['archive', 'flat', 'external'];
const KINDS: readonly WatchKind[] = ['view', 'review'];

export function readVideosState(search: string): VideosState {
  const params = new URLSearchParams(search);
  const tab = TABS.find((name) => name === params.get('tab'));
  const months = Number(params.get('months'));
  return {
    tab: tab ?? DEFAULT_STATE.tab,
    source: listOf(params.get('source'), SOURCES) ?? DEFAULT_STATE.source,
    origin: listOf(params.get('origin'), ORIGINS) ?? DEFAULT_STATE.origin,
    kind: listOf(params.get('kind'), KINDS) ?? DEFAULT_STATE.kind,
    months: params.has('months') && Number.isInteger(months) && months >= 0 ? months : DEFAULT_STATE.months,
    period: params.get('period') === 'month' ? 'month' : 'week',
  };
}

export function writeVideosState(state: VideosState): string {
  const params = new URLSearchParams();
  if (state.tab !== DEFAULT_STATE.tab) params.set('tab', state.tab);
  for (const name of ['source', 'origin', 'kind'] as const)
    if (state[name].join(',') !== DEFAULT_STATE[name].join(',')) params.set(name, state[name].join(','));
  if (state.months !== DEFAULT_STATE.months) params.set('months', String(state.months));
  if (state.period !== DEFAULT_STATE.period) params.set('period', state.period);
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** The filters every report takes. «Топ» narrows the period; the others are for all time. */
export function filterOf(state: VideosState, now = Date.now(), withPeriod = false): WatchFilter {
  const filter: WatchFilter = { kind: state.kind };
  if (state.source.length) filter.source = state.source;
  if (state.origin.length) filter.origin = state.origin;
  if (withPeriod && state.months > 0) filter.since = new Date(now - state.months * 30 * DAY).toISOString();
  return filter;
}

function listOf<T extends string>(value: string | null, allowed: readonly T[]): T[] | null {
  if (value === null) return null;
  return allowed.filter((item) => value.split(',').includes(item));
}
