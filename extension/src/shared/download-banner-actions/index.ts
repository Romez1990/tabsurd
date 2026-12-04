import { browser } from 'wxt/browser';

export const DOWNLOAD_BANNER_ACTION = 'tabsurd:download-banner-action';
export const DOWNLOAD_BANNER_MATCHES = 'tabsurd:download-banner-matches';

export type BannerAction =
  | { kind: 'show-file'; url: string }
  | { kind: 'show-folder'; url: string; folder: string }
  | { kind: 'play'; id: number }
  | { kind: 'like-video' | 'like-channel'; id: number; value: number }
  | { kind: 'mute-queue' }
  | { kind: 'mute-server'; server: 'local' | 'sync' }
  | { kind: 'open-match'; key: string; url: string; tabId: number };

export interface BannerMatch {
  key: string;
  label: string;
}

/** Run a download-banner action in the background, where the service clients and database are available. */
export async function runBannerAction(action: BannerAction): Promise<void> {
  const result = (await browser.runtime.sendMessage({ type: DOWNLOAD_BANNER_ACTION, action })) as
    | { error?: string }
    | undefined;
  if (!result || result.error) throw new Error(result?.error ?? 'Действие прервано');
}
