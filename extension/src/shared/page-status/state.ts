import type { LocalServiceSchemas } from '@/shared/api';

type PageKind = 'video' | 'channel';
type KnownDownload = LocalServiceSchemas['KnownResponse'];
type KnownWatch = LocalServiceSchemas['KnownWatchModel'];

/**
 * What the banner of a page shows (docs/extension/pages/site_page.md, section 3): the state of the video or of the
 * channel, asked from the service by the address, without contacting the site. The background sends partial state over the visible page port.
 */
export interface BannerState {
  kind: PageKind;
  error?: string | undefined;
  watchError?: string | undefined;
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
