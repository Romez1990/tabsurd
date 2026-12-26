import {
  PLAYER_PORT,
  PLAYER_STATE_KEY,
  type PlayerPosition,
  type PlayerVideo,
  remainsClosed,
  type SharedPlayer,
  videoCard,
} from '@/entities/watch';
import { lookupVideoId } from '@/features/download-banner';
import { sendBrowserPlayback, setPlayerPeriodic, subscribeToPlayer } from '@/features/service-events';
import {
  BROWSER_PLAYING_KEY,
  type BrowserPlaying,
  onBrowserObservationsRecorded,
  onBrowserPlayback,
} from '@/features/watch-tracking';
import type { NowPlayingMessage } from '@/shared/api';
import { type Browser, browser } from '@/shared/browser';

const VLC_KEY = 'playerVlcKey';
const pages = new Set<Browser.runtime.Port>();
let periodicEnabled = false;
let latest: PlayerPosition | null = null;
const views = new Set<Browser.runtime.Port>();
let shared: SharedPlayer | null = null;
let browserVideo: BrowserPlaying | null = null;
let vlcKey: string | null = null;
let subscriptionId = 0;
let topicKey = '';
let pending: Promise<void> = Promise.resolve();
let cardRequest = 0;
let lookup: { controller: AbortController; retryAfterSave: boolean } | undefined;

function serial(action: () => void | Promise<void>): void {
  pending = pending.then(action).catch((error: unknown) => console.error('Shared player', error));
}

/** Restore the shared card and register ports synchronously on worker wake-up (player.md, sections 1–3). */
export function startSharedPlayer(): void {
  serial(async () => {
    const values = await browser.storage.session.get([PLAYER_STATE_KEY, BROWSER_PLAYING_KEY, VLC_KEY]);
    shared = (values[PLAYER_STATE_KEY] as SharedPlayer | undefined) ?? null;
    browserVideo = (values[BROWSER_PLAYING_KEY] as BrowserPlaying | undefined) ?? null;
    vlcKey = typeof values[VLC_KEY] === 'string' ? values[VLC_KEY] : null;
    if (!shared && browserVideo) selectBrowser(browserVideo);
    if (shared?.card === 'loading') {
      if (shared.video.videoId !== null) loadCard(shared.video.key, shared.video.videoId);
      else resolveBrowserId();
    }
    subscribe();
  });

  onBrowserObservationsRecorded(() =>
    serial(() => {
      if (lookup) lookup.retryAfterSave = true;
      else resolveBrowserId();
    }),
  );
  onBrowserPlayback((value, reason) => {
    serial(() => {
      const starts =
        value.startedAt !== browserVideo?.startedAt ||
        value.observation.player_id !== browserVideo?.observation.player_id ||
        value.tabId !== browserVideo?.tabId ||
        value.observation.url !== browserVideo?.observation.url;
      browserVideo = value;
      const previousSubscription = subscriptionId;
      if (value.observation.state === 'playing' && starts) selectBrowser(value);
      if (subscriptionId === previousSubscription && (reason !== 'progress' || periodicEnabled)) forwardBrowser(reason);
    });
  });
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== PLAYER_PORT || !port.sender?.url?.startsWith(browser.runtime.getURL('/'))) return;
    port.onMessage.addListener((message) =>
      serial(() => {
        const current = shared;
        if (message === 'visible' || message === 'hidden') {
          pages.add(port);
          setVisible(port, message === 'visible');
        } else if (current && message?.close === current.video.key) {
          shared = { ...current, closed: true };
          syncPeriodic();
          save();
        } else if (current && typeof message?.refresh === 'number' && current.video.videoId === message.refresh) {
          if (message.previewChanged) {
            shared = { ...current, previewRevision: Date.now() };
            save();
          }
          loadCard(current.video.key, message.refresh);
        }
      }),
    );
    port.onDisconnect.addListener(() =>
      serial(() => {
        pages.delete(port);
        setVisible(port, false);
      }),
    );
  });
}

/** Apply the current subscription's snapshot; the last video survives a disconnected VLC (player.md, section 1). */
export function onPlayerSnapshot(message: NowPlayingMessage): void {
  serial(() => {
    if (message.subscription_id !== subscriptionId) return;
    const vlc = message.now_playing;
    if (vlc?.video) {
      const video = vlc.video;
      const key = `vlc:${video.key}`;
      if (key !== vlcKey) {
        vlcKey = key;
        void browser.storage.session.set({ [VLC_KEY]: key }).catch(console.error);
        select({
          key,
          source: 'vlc',
          videoId: video.id,
          fileId: video.file_id,
          title: video.title,
          preview: video.preview,
          url: null,
          tabId: null,
        });
      }
    }
    const selected = shared?.video;
    if (!selected || message.subscription_id !== subscriptionId) return;
    if (selected.source === 'browser') {
      const reading = message.browser;
      if (reading && reading.video_id === selected.videoId) {
        deliver(message.periodic, {
          key: selected.key,
          state: reading.state,
          position: reading.position,
          length: reading.length ?? 0,
          queue: null,
          loop: false,
          hasNext: false,
          hasPrevious: false,
          map: reading.map,
        });
      } else forwardBrowser();
    } else if (vlc && 'position' in vlc && vlc.video && selected.key === `vlc:${vlc.video.key}`) {
      deliver(message.periodic, {
        key: selected.key,
        state: vlc.state,
        position: vlc.position,
        length: vlc.length,
        queue: vlc.queue,
        loop: vlc.loop,
        hasNext: vlc.has_next,
        hasPrevious: vlc.has_previous,
        map: message.map,
      });
    }
  });
}

function selectBrowser(value: BrowserPlaying): void {
  const observation = value.observation;
  select({
    key: `browser:${observation.url}`,
    source: 'browser',
    videoId: null,
    fileId: null,
    title: observation.title || observation.url,
    preview: observation.thumbnail_url ?? null,
    url: observation.url,
    tabId: value.tabId,
  });
}

function select(video: PlayerVideo): void {
  if (shared?.video.key === video.key) {
    if (shared.video.tabId !== video.tabId) {
      shared = { ...shared, video: { ...shared.video, tabId: video.tabId } };
      save();
    }
    if (video.source === 'browser') resolveBrowserId();
    return;
  }
  lookup?.controller.abort();
  lookup = undefined;
  cardRequest++;
  shared = { video, card: 'loading', closed: remainsClosed(shared, video) };
  deliver(false, null);
  save();
  subscribe();
  syncPeriodic();
  if (video.videoId !== null) loadCard(video.key, video.videoId);
  else resolveBrowserId();
}

function resolveBrowserId(): void {
  const video = shared?.video;
  if (!video?.url || video.videoId !== null || lookup) return;
  // The selected video survives tab changes and stops. Switching away invalidates this request even on return.
  const request = { controller: new AbortController(), retryAfterSave: false };
  lookup = request;
  void lookupVideoId(video.url, request.controller.signal)
    .catch((error: unknown) => {
      console.error('Player video lookup', error);
      return null;
    })
    .then((videoId) =>
      serial(() => {
        if (lookup !== request) return;
        lookup = undefined;
        if (!shared || shared.video.key !== video.key) return;
        if (videoId === null) {
          if (request.retryAfterSave) resolveBrowserId();
          return;
        }
        shared = { ...shared, video: { ...shared.video, videoId } };
        save();
        loadCard(video.key, videoId);
        forwardBrowser();
      }),
    );
}

function loadCard(key: string, videoId: number): void {
  const request = ++cardRequest;
  void videoCard(videoId)
    .then((card) =>
      serial(() => {
        if (shared?.video.key !== key || request !== cardRequest) return;
        shared = { ...shared, card: { data: card } };
        save();
      }),
    )
    .catch((error: unknown) =>
      serial(() => {
        if (shared?.video.key !== key || request !== cardRequest) return;
        console.error('Player card', error);
        shared = { ...shared, card: 'failed' };
        save();
      }),
    );
}

function subscribe(): void {
  const source = shared?.video.source ?? 'vlc';
  // Different browser videos can both have a null video_id before the first observations are saved.
  const next = source === 'browser' ? shared?.video.key : source;
  if (!next || topicKey === next) return;
  topicKey = next;
  subscribeToPlayer({ source, subscription_id: ++subscriptionId });
  forwardBrowser();
}

function forwardBrowser(reason: 'seek' | 'progress' | 'update' = 'update'): void {
  const observation = browserVideo?.observation;
  if (shared?.video.source !== 'browser' || observation?.url !== shared.video.url || !observation) return;
  sendBrowserPlayback({
    reason,
    subscription_id: subscriptionId,
    video_id: shared.video.videoId,
    position: observation.position,
    length: observation.length ?? null,
    state: observation.state,
  });
}

function save(): void {
  void browser.storage.session.set({ [PLAYER_STATE_KEY]: shared }).catch(console.error);
}

function setVisible(port: Browser.runtime.Port, visible: boolean): void {
  if (visible === views.has(port)) return;
  if (visible) views.add(port);
  else views.delete(port);
  syncPeriodic();
  if (visible && periodicEnabled && latest) postPosition(port, latest);
}

function syncPeriodic(): void {
  const enabled = views.size > 0 && !shared?.closed;
  if (periodicEnabled === enabled) return;
  periodicEnabled = enabled;
  if (enabled) {
    if (latest?.state === 'playing') latest = null;
    forwardBrowser('progress');
  }
  setPlayerPeriodic(enabled);
}

function deliver(periodic: boolean, position: PlayerPosition | null): void {
  if (periodic && !periodicEnabled) return;
  latest = position;
  for (const port of periodic ? views : pages) postPosition(port, position);
}

function postPosition(port: Browser.runtime.Port, position: PlayerPosition | null): void {
  try {
    port.postMessage(position);
  } catch {
    // Chrome can close a page before its disconnect callback runs.
    pages.delete(port);
    setVisible(port, false);
  }
}
