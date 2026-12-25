import { type Observation, queueObservation, sendQueuedObservations } from '@/entities/observation';
import { ServerUnreachableError } from '@/shared/api';
import { browser, hasSiteAccess } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { openNextTab } from '@/shared/tab-opening';
import { OBSERVATION_MESSAGE, SEEK_DONE_MESSAGE, SEEK_TAKE_MESSAGE, SEEK_WAIT_MS } from '@/shared/watch-messages';
import { BROWSER_PLAYING_KEY, type BrowserPlaying, selectBrowserPlayback } from './browser-playing';

/**
 * The background side of watch tracking (docs/extension/technologies.md, section 2.7): the script on sites is
 * registered only with the «Учёт просмотров» setting and a connected profile; the observations go to the queue of
 * the extension and from it to the local service.
 */
const SCRIPT_ID = 'tabsurd-watch-tracker';
const SCRIPT_FILE = '/content-scripts/watch-tracker.js';
/** A batch goes out after this delay, even while observations keep arriving. */
const SEND_DELAY_MS = 2000;
const seekKey = (tabId: number) => `watchSeek:${tabId}`;

/** Registers or unregisters the script on sites by the settings; Chrome itself keeps the registration across runs. */
export async function syncWatchRegistration(): Promise<void> {
  const settings = await getSettings();
  const wanted = settings.sitesWatchTracking && Boolean(settings.localServiceKey) && (await hasSiteAccess());
  const registered = (await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] })).length > 0;
  if (wanted === registered) return;
  if (!wanted) {
    await browser.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    return;
  }
  await browser.scripting.registerContentScripts([
    {
      id: SCRIPT_ID,
      js: [SCRIPT_FILE],
      matches: ['<all_urls>'],
      allFrames: true,
      matchOriginAsFallback: true,
      runAt: 'document_start',
      persistAcrossSessions: true,
    },
  ]);
}

/** Messages of the script on sites: observations and the seek of a page opened from the watch map. */
export function onWatchMessage(
  message: unknown,
  sender: { tab?: { id?: number | undefined } | undefined },
  sendResponse: (answer: { seconds: number } | null) => void,
): boolean {
  const request = message as { type?: string; observation?: Observation; reason?: unknown } | undefined;
  const tabId = sender.tab?.id;
  if (request?.type === OBSERVATION_MESSAGE && request.observation) {
    void collect(request.observation, tabId ?? null, request.reason).catch((e: unknown) =>
      console.error('watch observation lost', e),
    );
    return false;
  }
  if (request?.type === SEEK_TAKE_MESSAGE) {
    void takeSeek(tabId).then(sendResponse);
    return true;
  }
  if (request?.type === SEEK_DONE_MESSAGE && tabId !== undefined) void browser.storage.session.remove(seekKey(tabId));
  return false;
}

type PlaybackListener = (value: BrowserPlaying, reason: 'seek' | 'progress' | 'update') => void;
let onPlayback: PlaybackListener | undefined;

/** Send player observations directly inside the background worker. */
export function onBrowserPlayback(listener: PlaybackListener): void {
  onPlayback = listener;
}

async function collect(observation: Observation, tabId: number | null, cause: unknown): Promise<void> {
  // The profile was disconnected while the page was open: the observation has no one to go to.
  if (!(await getSettings()).localServiceKey) return;
  await queueObservation(observation);
  // The player of the extension pages shows the last video played in a tab and goes to that tab
  // (docs/extension/pages/player.md, sections 1 and 2).
  scheduleSend();
  const previous =
    currentBrowser ??
    ((await browser.storage.session.get(BROWSER_PLAYING_KEY))[BROWSER_PLAYING_KEY] as BrowserPlaying | undefined);
  const selected = selectBrowserPlayback(previous, observation, tabId, observedStates);
  if (!selected) return;
  currentBrowser = selected;
  const reason =
    cause === 'seek'
      ? 'seek'
      : cause === 'progress' &&
          previous?.startedAt === selected.startedAt &&
          previous?.observation.state === observation.state &&
          previous.observation.length === observation.length
        ? 'progress'
        : 'update';
  onPlayback?.(selected, reason);
  if (reason !== 'progress') await browser.storage.session.set({ [BROWSER_PLAYING_KEY]: currentBrowser });
}

let onRecorded: (() => void) | undefined;

/** Notify the player after a batch makes new browser videos available (player.md, section 1). */
export function onBrowserObservationsRecorded(callback: () => void): void {
  onRecorded = callback;
}

const observedStates = new Map<string, Observation['state']>();
let currentBrowser: BrowserPlaying | undefined;
let sendTimer: ReturnType<typeof setTimeout> | undefined;
let sending = false;
let sendAgain = false;

/** Sends the queue soon; also when Tidy Reel answers again (the queue waited for it). */
export function scheduleSend(): void {
  if (sending) {
    sendAgain = true;
    return;
  }
  if (sendTimer !== undefined) return;
  sendTimer = setTimeout(() => {
    sendTimer = undefined;
    void sendNow();
  }, SEND_DELAY_MS);
}

async function sendNow(): Promise<void> {
  sending = true;
  try {
    if ((await sendQueuedObservations()) > 0) onRecorded?.();
  } catch (error) {
    // The service is down: the observations wait in the queue and go when it is online again.
    if (!(error instanceof ServerUnreachableError)) console.error('sending observations failed', error);
  } finally {
    sending = false;
    if (sendAgain) {
      sendAgain = false;
      scheduleSend();
    }
  }
}

/**
 * Opens the page of a video at a second (the watch map of a video from the browser,
 * docs/extension/technologies.md, section 2.7). Works from any extension page: it needs `storage.session`.
 */
export async function openPageAt(url: string, seconds: number, active = true): Promise<void> {
  const tab = await openNextTab({ url, active });
  if (tab.id === undefined) return;
  await browser.storage.session.set({ [seekKey(tab.id)]: { seconds, at: Date.now() } });
}

async function takeSeek(tabId: number | undefined): Promise<{ seconds: number } | null> {
  if (tabId === undefined) return null;
  const key = seekKey(tabId);
  const stored = (await browser.storage.session.get(key))[key] as { seconds: number; at: number } | undefined;
  if (!stored) return null;
  if (Date.now() - stored.at > SEEK_WAIT_MS) {
    await browser.storage.session.remove(key);
    return null;
  }
  return { seconds: stored.seconds };
}
