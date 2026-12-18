export const BANNER_PAGE = '/saved-banner.html';

/** Messages from the banner iframe to the script on the site page. */
/** Global variable of the extension isolated world on the page: found records for the banner. */
export const MATCHES_GLOBAL = '__tabsurdSavedMatches';

export type BannerFrameMessage = { tabsurd: 'banner-height'; height: number } | { tabsurd: 'banner-close' };

export const DOWNLOAD_BANNER_PAGE = '/download-banner.html';
export const DOWNLOAD_INFO_GLOBAL = '__tabsurdDownloadInfo';
/** Tells the injected loader of a tab to remove the banner iframe. */
export const HIDE_BANNER_MESSAGE = 'tabsurd:hide-download-banner';

export const PAGE_CHANGED_MESSAGE = 'tabsurd:page-changed';

export interface DownloadBannerInfo {
  url: string;
  kind: 'video' | 'channel';
  tabId: number;
}

export type DownloadFrameMessage =
  | { tabsurd: 'download-banner-height'; height: number }
  | { tabsurd: 'download-banner-close' };
export const OPEN_FORM_MESSAGE = 'tabsurd:open-download-form';
