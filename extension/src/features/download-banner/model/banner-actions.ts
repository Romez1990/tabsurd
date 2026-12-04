import { showChannelFolder, showKnownDownload } from '@/entities/download';
import { muteAttention } from '@/entities/queue';
import { likeChannel, likeVideo, playFile } from '@/entities/watch';
import { muteServerCase } from '@/shared/api';
import { browser } from '@/shared/browser';
import { type BannerAction, DOWNLOAD_BANNER_ACTION, DOWNLOAD_BANNER_MATCHES } from '@/shared/download-banner-actions';
import { errorText } from '@/shared/lib';
import { loadPageMatches, watchPageMatches } from './page-matches';

/** Handle actions and saved matches for the extension-owned iframe (site_page.md, section 3). */
export function startDownloadBannerActions(): void {
  const frame = browser.runtime.getURL('/download-banner.html');
  const fromBanner = (url: string | undefined) => url?.split('?')[0] === frame;
  browser.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    const request = message as { type?: string; action?: BannerAction } | undefined;
    if (request?.type !== DOWNLOAD_BANNER_ACTION || !request.action || !fromBanner(sender.url)) return false;
    void runAction(request.action).then(
      () => respond({}),
      (error: unknown) => respond({ error: errorText(error) }),
    );
    return true;
  });
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== DOWNLOAD_BANNER_MATCHES || !fromBanner(port.sender?.url)) return;
    let stop: (() => void) | undefined;
    port.onMessage.addListener((message: { urls?: unknown; tabId?: unknown }) => {
      const { urls, tabId } = message;
      if (
        !Array.isArray(urls) ||
        urls.length > 2 ||
        !urls.every((url) => typeof url === 'string') ||
        typeof tabId !== 'number'
      )
        return;
      stop?.();
      stop = watchPageMatches((find) => {
        port.postMessage(
          urls.flatMap((url: string) => find(url, tabId).map(({ key, label }) => ({ key, label, url }))),
        );
      });
    });
    port.onDisconnect.addListener(() => stop?.());
  });
}

async function runAction(action: BannerAction): Promise<unknown> {
  switch (action.kind) {
    case 'show-file':
      return showKnownDownload(action.url);
    case 'show-folder':
      return showChannelFolder(action.url, action.folder);
    case 'play':
      return playFile(action.id);
    case 'like-video':
      return likeVideo(action.id, action.value);
    case 'like-channel':
      return likeChannel(action.id, action.value);
    case 'mute-queue':
      return muteAttention();
    case 'mute-server':
      return muteServerCase(action.server);
    case 'open-match': {
      const find = await loadPageMatches();
      return find(action.url, action.tabId)
        .find(({ key }) => key === action.key)
        ?.open();
    }
  }
}
