import { type KnownDownload, knownDownload, knownSubscription, type PageKind, pageKind } from '@/entities/download';
import { type KnownWatch, knownWatch } from '@/entities/watch';
import { browser } from '@/shared/browser';
import { displayPath } from '@/shared/lib';

/**
 * What the banner of a page shows (docs/extension/pages/site_page.md, section 3): the state of the video or of the
 * channel, asked from the service by the address, without contacting the site. The background script (and the popup
 * after the form) put it into `storage.session`, the banner follows `storage.onChanged`.
 */
export interface BannerState {
  kind: PageKind;
  status?: KnownDownload;
  /** A video: where the downloaded file is now. */
  downloaded: string | null;
  /** A video: the number of the downloaded file, for «Play». */
  fileId: number | null;
  /** A video: the folder it is queued to, not downloaded yet. */
  queued: string | null;
  /** A channel: the id of the subscription. */
  subscriptionId: number | null;
  /** A video: what the viewing statistics know of it (site_page.md, section 2); null — never opened. */
  watch: KnownWatch | null;
}

const STATES_KEY = 'tabsurd.downloadBannerStates';
/** The states of the pages seen lately; older ones are dropped so that the session storage does not grow. */
const MAX_STATES = 50;

type States = Record<string, BannerState>;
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
export async function refreshBannerState(url: string, knownKind?: PageKind): Promise<void> {
  const kind = knownKind ?? pageKind(url) ?? (await readBannerState(url))?.kind;
  if (!kind) return;
  const state: BannerState =
    kind === 'video'
      ? await videoState(url)
      : {
          kind,
          downloaded: null,
          fileId: null,
          queued: null,
          subscriptionId: await knownSubscription(url),
          watch: null,
        };
  const store = storageWork.then(async () => {
    const states = await readStates();
    // Insertion order is the age: the address is put to the end again.
    delete states[url];
    states[url] = state;
    const urls = Object.keys(states);
    for (const old of urls.slice(0, Math.max(0, urls.length - MAX_STATES))) delete states[old];
    await browser.storage.session.set({ [STATES_KEY]: states });
  });
  storageWork = store.catch(() => undefined);
  await store;
}

async function videoState(url: string): Promise<BannerState> {
  const [status, watch] = await Promise.all([
    knownDownload(url),
    knownWatch(url).catch((error: unknown) => {
      console.error(error);
      return null;
    }),
  ]);
  return {
    kind: 'video',
    status,
    downloaded: status.downloaded,
    fileId: status.file_id ?? null,
    queued: status.queued,
    subscriptionId: null,
    watch: watch?.video_id == null ? null : watch,
  };
}

/** The stored state of the page, or null before the first answer of the service. */
export async function readBannerState(url: string): Promise<BannerState | null> {
  return (await readStates())[url] ?? null;
}

/** The banner follows the state of its own page; returns the unsubscribe function. */
export function watchBannerState(url: string, onState: (state: BannerState) => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    const state = (changes[STATES_KEY]?.newValue as States | undefined)?.[url];
    if (area === 'session' && state) onState(state);
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

async function readStates(): Promise<States> {
  return ((await browser.storage.session.get(STATES_KEY))[STATES_KEY] as States | undefined) ?? {};
}
