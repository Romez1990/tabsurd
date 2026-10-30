import type { Observation } from '@/entities/observation';
import { browser } from '@/shared/browser';
import { whenSiteSettingOff } from '@/shared/config';
import { readPageInfo } from './page-info';
import { MEDIA_EVENTS, PlayerTracker } from './tracker';

/** Messages of the script on sites to the background script. */
export const OBSERVATION_MESSAGE = 'tabsurd:watch-observation';
export const SEEK_TAKE_MESSAGE = 'tabsurd:watch-seek-take';
export const SEEK_DONE_MESSAGE = 'tabsurd:watch-seek-done';
/** The player of the extension pages to the script in an open tab: seek now. */
export const SEEK_NOW_MESSAGE = 'tabsurd:watch-seek-now';

/** How long the page looks for its player to seek it (docs/extension/technologies.md, section 2.7). */
export const SEEK_WAIT_MS = 30_000;
const SEEK_TRY_MS = 500;
/** The script may be injected twice into one document (an update of the extension): it starts once. */
const STARTED_GLOBAL = '__tabsurdWatchTracking';
const scope = globalThis as Record<string, unknown>;

/**
 * Starts watch tracking in this frame (docs/extension/technologies.md, section 2.7): the media events are
 * caught on `document` in the capture phase. Switched off in the settings — every listener is removed at once and
 * nothing more is sent.
 */
export function startWatchTracking(): void {
  if (scope[STARTED_GLOBAL]) return;
  scope[STARTED_GLOBAL] = true;
  const tracker = new PlayerTracker(sendObservation, () => readPageInfo(document));
  const onMedia = (event: Event) => {
    if (event.target instanceof HTMLVideoElement) tracker.onEvent(event.target, event.type);
  };
  const onLeave = () => tracker.stopAll();
  for (const type of MEDIA_EVENTS) document.addEventListener(type, onMedia, true);
  window.addEventListener('pagehide', onLeave);
  const stopSeek = seekWhenAsked();
  browser.runtime.onMessage.addListener(onSeekNow);
  whenSiteSettingOff('sitesWatchTracking', () => {
    for (const type of MEDIA_EVENTS) document.removeEventListener(type, onMedia, true);
    window.removeEventListener('pagehide', onLeave);
    browser.runtime.onMessage.removeListener(onSeekNow);
    stopSeek();
  });
}

function sendObservation(observation: Observation): void {
  // The extension was updated or reloaded: this old script has no one to talk to.
  void browser.runtime.sendMessage({ type: OBSERVATION_MESSAGE, observation }).catch(() => undefined);
}

/**
 * The page was opened from the watch map at a second: once the player of this frame is there, it is moved to it
 * (docs/extension/technologies.md, section 2.7). Returns the stop.
 */
function seekWhenAsked(): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => clearInterval(timer);
  void (browser.runtime.sendMessage({ type: SEEK_TAKE_MESSAGE }) as Promise<{ seconds: number } | null>)
    .catch(() => null)
    .then((asked) => {
      if (!asked) return;
      const deadline = Date.now() + SEEK_WAIT_MS;
      timer = setInterval(() => {
        const video = findSeekable(asked.seconds);
        if (!video && Date.now() < deadline) return;
        stop();
        if (video) video.currentTime = asked.seconds;
        void browser.runtime.sendMessage({ type: SEEK_DONE_MESSAGE }).catch(() => undefined);
      }, SEEK_TRY_MS);
    });
  return stop;
}

/** The player of the extension pages seeks this open tab (docs/extension/technologies.md, section 2.7). */
function onSeekNow(message: unknown): undefined {
  const request = message as { type?: string; seconds?: number } | undefined;
  if (request?.type !== SEEK_NOW_MESSAGE || typeof request.seconds !== 'number') return;
  const video = findSeekable(request.seconds);
  if (video) video.currentTime = request.seconds;
}

function findSeekable(seconds: number): HTMLVideoElement | undefined {
  return [...document.querySelectorAll('video')].find(
    (video) => video.readyState >= HTMLMediaElement.HAVE_METADATA && !(video.duration < seconds),
  );
}
