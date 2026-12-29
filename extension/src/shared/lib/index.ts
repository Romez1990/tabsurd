export { formatCount } from '@/shared/count';
export { errorText } from './errors';
export {
  focusSearchField,
  type Hotkey,
  hotkeyTitle,
  isTypingTarget,
  matchesHotkey,
  SEARCH_FIELD_ATTRIBUTE,
  useHotkeys,
} from './hotkeys';
export { displayPath } from './path';
export { singleFlight } from './single-flight';
export { runBySite, SiteSkippedError, siteFetch } from './site-fetch';
export {
  type Condition,
  contains,
  matches,
  mentionedSources,
  normalize,
  parseQuery,
  relevance,
  SEARCH_SOURCES,
  type SearchDoc,
  type SearchSource,
  SearchSyntaxError,
} from './smart-search';
export { DAY, dayIndex, dayKey, formatDateTime, HOUR, hourKey, MINUTE, monthKey, sleep } from './time';
export { hostOf, mostCommonHostUrl, parseUrl } from './url';

/** A verified local video may use a library token, a review token or a job ID. */
export type PlaybackAction = () => Promise<unknown>;

export function appendPlayback(run: PlaybackAction) {
  window.dispatchEvent(new CustomEvent('tabsurd:append-playback', { detail: run }));
}

export function playbackMenu(event: import('react').MouseEvent, run: PlaybackAction) {
  event.preventDefault();
  event.stopPropagation();
  window.dispatchEvent(
    new CustomEvent('tabsurd:playback-menu', {
      detail: { top: event.clientY, left: event.clientX, run },
    }),
  );
}
