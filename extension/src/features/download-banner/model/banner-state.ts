import type { BannerState } from '@/shared/page-status';

export type { BannerState } from '@/shared/page-status';

import { channelFileStatus, knownSubscription } from '@/entities/download';
import { displayPath } from '@/shared/lib';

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

export async function channelState(url: string): Promise<BannerState> {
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
