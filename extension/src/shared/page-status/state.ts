import { browser } from 'wxt/browser';
import type { LocalServiceSchemas } from '@/shared/api';

type PageKind = 'video' | 'channel';
type KnownDownload = LocalServiceSchemas['KnownResponse'];
type KnownWatch = LocalServiceSchemas['KnownWatchModel'];

/**
 * What the banner of a page shows (docs/extension/pages/site_page.md, section 3): the state of the video or of the
 * channel, asked from the service by the address, without contacting the site. The background script (and the popup
 * after the form) put it into `storage.session`, the banner follows `storage.onChanged`.
 */
export interface BannerState {
  kind: PageKind;
  error?: string;
  status?: KnownDownload;
  /** A video: where the downloaded file is now. */
  downloaded: string | null;
  /** A video: the number of the downloaded file, for «Play». */
  fileId: number | null;
  /** A video: the folder it is queued to, not downloaded yet. */
  queued: string | null;
  /** A channel: the id of the subscription. */
  subscriptionId: number | null;
  channelFolders?: string[];
  channelHasAll?: boolean;
  /** A video: what the viewing statistics know of it (site_page.md, section 2); null — never opened. */
  watch: KnownWatch | null;
}

export const STATES_KEY = 'tabsurd.downloadBannerStates';
type States = Record<string, BannerState>;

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

export async function readStates(): Promise<States> {
  return ((await browser.storage.session.get(STATES_KEY))[STATES_KEY] as States | undefined) ?? {};
}
