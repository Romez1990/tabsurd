import { type BannerState, readBannerState, readStates, STATES_KEY } from '@/shared/page-status';

export { type BannerState, readBannerState, watchBannerState } from '@/shared/page-status';

import {
  channelFileStatus,
  type KnownDownload,
  knownDownload,
  knownSubscription,
  type PageKind,
  pageKind,
} from '@/entities/download';
import { type KnownWatch, knownWatch } from '@/entities/watch';
import { browser } from '@/shared/browser';
import { displayPath } from '@/shared/lib';

/** The states of the pages seen lately; older ones are dropped so that the session storage does not grow. */
const MAX_STATES = 50;

let storageWork: Promise<void> = Promise.resolve();

/** "Model/Tag" of the folder a video is queued to. */
export function queuedLabel(folder: string): string {
  return lastParts(folder, 2);
}

/** "Model/Tag/file.mp4" of a downloaded video. */
export function downloadedLabel(path: string): string {
  return lastParts(path, 3);
}

function lastParts(path: string, count: number): string {
  return displayPath(path).split('/').filter(Boolean).slice(-count).join('/');
}

/** Asks the service about the page and stores the answer for its banner. Nothing is stored if the page is not a video or a channel. */
export async function refreshBannerState(url: string, knownKind?: PageKind, current = () => true): Promise<void> {
  const kind = knownKind ?? pageKind(url) ?? (await readBannerState(url))?.kind;
  if (!kind) return;
  const state: BannerState = kind === 'video' ? await videoState(url) : await channelState(url);
  await storeBannerState(url, (previous) =>
    current() ? state : previous && kind === 'video' ? { ...previous, watch: state.watch } : undefined,
  );
}

/** Publish a failed initial status lookup to the popup and banner. */
export async function publishPageStatusError(url: string, error: string): Promise<void> {
  await storeBannerState(url, (previous) => ({
    ...videoBannerState(
      previous?.status ?? { downloaded: null, queued: null, paused: false, no_music: false, reupload: false },
      previous?.watch ?? null,
    ),
    error,
  }));
}

/** Store the status delivered by the queue subscription without another HTTP request. */
export async function applyPageStatus(url: string, status: KnownDownload): Promise<void> {
  await storeBannerState(url, (previous) => videoBannerState(status, previous?.watch ?? null));
}

function storeBannerState(url: string, getState: (previous?: BannerState) => BannerState | undefined): Promise<void> {
  const store = storageWork.then(async () => {
    const states = await readStates();
    const state = getState(states[url]);
    if (!state) return;
    // Insertion order is the age: the address is put to the end again.
    delete states[url];
    states[url] = state;
    const urls = Object.keys(states);
    for (const old of urls.slice(0, Math.max(0, urls.length - MAX_STATES))) delete states[old];
    await browser.storage.session.set({ [STATES_KEY]: states });
  });
  storageWork = store.catch(() => undefined);
  return store;
}

async function channelState(url: string): Promise<BannerState> {
  const [subscriptionId, fileStatus] = await Promise.all([knownSubscription(url), channelFileStatus(url)]);
  return {
    kind: 'channel',
    downloaded: null,
    fileId: null,
    queued: null,
    subscriptionId,
    channelFolders: fileStatus.folders,
    channelHasAll: fileStatus.has_all,
    watch: null,
  };
}

async function videoState(url: string): Promise<BannerState> {
  const [status, watch] = await Promise.all([
    knownDownload(url),
    knownWatch(url).catch((error: unknown) => {
      console.error(error);
      return null;
    }),
  ]);
  return videoBannerState(status, watch?.video_id == null ? null : watch);
}

function videoBannerState(status: KnownDownload, watch: KnownWatch | null): BannerState {
  return {
    kind: 'video',
    status,
    downloaded: status.downloaded,
    fileId: status.file_id ?? null,
    queued: status.queued,
    subscriptionId: null,
    watch,
  };
}
