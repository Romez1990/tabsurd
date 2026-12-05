import {
  connectedClient,
  type GroupAction,
  type ItemAction,
  type LocalServiceClient,
  type LocalServiceSchemas,
  moveQueueGroup,
  moveQueueItem,
  type QueueAfter,
  queueGroupAction,
  queueItemAction,
  type RunPreset,
  serviceErrorText,
  setQueuePause,
} from '@/shared/api';
import { browser } from '@/shared/browser';
import { parseUrl } from '@/shared/lib';

/**
 * Downloading through the local service (tidy-reel/docs/local_service/local_service.md, section 7.4).
 * The extension always passes site cookies: it is not known beforehand whether the video is private (docs/extension/pages/downloads.md).
 */

type S = LocalServiceSchemas;
export type Cookie = S['Cookie'];
export type Check = S['local_service__schemas__downloads__CheckResponse'];
export type ChannelCheck = S['ChannelCheckResponse'];
export type DownloadGroupSummary = S['DownloadGroupSummaryModel'];
export type DownloadJobSummary = S['DownloadJobSummaryModel'];
export type DownloadQueue = S['DownloadQueueModel'];
export type DownloadGroup = S['DownloadGroupModel'];
export type DownloadJob = S['DownloadJobModel'];
export type Filters = S['Filters'];
export type Subscription = S['SubscriptionModel'];
export type ModelMatch = S['ModelMatchModel'];
export type FolderListing = S['SubfoldersResponse'];
export type FolderKind = S['SubfolderModel']['kind'];
export type FolderHint = S['FolderHintModel'];

/** A main library: its name is the first part of the paths the form shows, `path` is its folder. */
export interface LibraryRoot {
  name: string;
  path: string;
}

export class NotConnectedError extends Error {
  constructor() {
    super('Профиль не подключён к Tidy Reel (Настройки)');
  }
}

/**
 * How to queue: "Temporarily keep the original" and "Start the queue" (docs/extension/pages/downloads.md, section 0).
 */
export interface EnqueueOptions {
  keepOriginal: boolean;
  paused: boolean;
  priority: number;
  musicOnly?: boolean;
  /** Downloads videos without music into `New/No music` instead of deleting them (downloader.md, section 8). */
  keepNoMusic?: boolean;
  /** False for «Папка без модели»: the service refuses a model folder (downloader.md, section 4). */
  insideModel?: boolean;
}

export type { GroupAction, ItemAction };

/** The actions of every queue (pause, cancel, retry, skip, show, move) and the ones of a downloaded video only. */
export type DownloadAction = ItemAction | 'play' | 'original-play' | 'original-done';

export async function downloadAction(id: number, action: DownloadAction): Promise<void> {
  if (action === 'play' || action === 'original-play' || action === 'original-done') {
    const route = {
      play: '/api/downloads/jobs/{job_id}/play',
      'original-play': '/api/downloads/jobs/{job_id}/original/play',
      'original-done': '/api/downloads/jobs/{job_id}/original/done',
    } as const;
    return done(await (await client()).POST(route[action], { params: { path: { job_id: id } } }));
  }
  return queueItemAction('downloads', id, action);
}

/**
 * Creates a model in a folder outside models written from the library name, `R lang T/Games/Conditioning/_BNWO`; the
 * service makes the missing tags (docs/extension/pages/downloads.md, section 0).
 */
export async function createModel(folder: string, channelUrl: string, name: string): Promise<string> {
  const created = unwrap(
    await (await client()).POST('/api/library/models', { body: { folder, channel_url: channelUrl, name } }),
  ).folder;
  if (!created) throw new Error('Сервис не создал папку');
  return created;
}

/** Models whose folder name holds the query, for "Add to a model…"; nothing for an empty query. */
export async function searchModels(query: string, limit = 20): Promise<ModelMatch[]> {
  return unwrap(await (await client()).GET('/api/library/models/search', { params: { query: { query, limit } } }));
}

/** Subfolders of a folder of the main libraries, or the libraries themselves without a path (the folder browser). */
export async function listFolders(path?: string): Promise<FolderListing> {
  return unwrap(await (await client()).GET('/api/library/folders', { params: { query: { path: path ?? null } } }));
}

/**
 * Suggestions for a path field: `path` is typed from the library name, `insideModel` is the field «Папка в модели»
 * (otherwise models are not suggested); `signal` cancels the request (docs/extension/pages/downloads.md, section 0).
 */
export async function folderHints(path: string, insideModel: boolean, signal: AbortSignal): Promise<FolderHint[]> {
  return unwrap(
    await (await client()).GET('/api/library/folders/hints', {
      params: { query: { path, inside_model: insideModel } },
      signal,
    }),
  );
}

let roots: Promise<LibraryRoot[]> | null = null;

/** The main libraries with their names, once per page: the form writes paths from the library name. */
export function libraryRoots(): Promise<LibraryRoot[]> {
  roots ??= listFolders()
    .then((listing) => listing.folders.map((folder) => ({ name: folderName(folder.path), path: folder.path })))
    .catch((e: unknown) => {
      roots = null;
      throw e;
    });
  return roots;
}

function folderName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/** Saves the channel link in an existing model; the service refuses if another model has it (docs/extension/pages/downloads.md, section 0). */
export async function linkModel(modelFolder: string, channelUrl: string): Promise<void> {
  done(
    await (await client()).POST('/api/library/models/link', {
      body: { model_folder: modelFolder, channel_url: channelUrl },
    }),
  );
}

/** The folder dialog of Windows over the browser; `title` is the title of its window. Null if cancelled. */
export async function pickFolder(title: string, initial?: string): Promise<string | null> {
  return unwrap(await (await client()).POST('/api/library/folders/pick', { body: { title, initial: initial ?? null } }))
    .folder;
}

export async function updateSubscription(id: number, change: S['UpdateRequest']): Promise<Subscription> {
  return unwrap(
    await (await client()).PUT('/api/subscriptions/{subscription_id}', {
      params: { path: { subscription_id: id } },
      body: change,
    }),
  );
}

export async function unsubscribe(id: number): Promise<void> {
  done(
    await (await client()).DELETE('/api/subscriptions/{subscription_id}', {
      params: { path: { subscription_id: id } },
    }),
  );
}

export async function checkSubscriptionsNow(id?: number): Promise<void> {
  done(await (await client()).POST('/api/subscriptions/check', { body: { id: id ?? null } }));
}

/** One checked file of the redownload (tidy-reel/docs/downloader.md, section 10). */
export type RedownloadFile = S['RedownloadFileModel'];
export type ModelChannel = S['ModelChannelModel'];
export type ChannelsMatch = S['MatchModel'];
export type MatchCandidate = S['CandidateModel'];

/** The files checked in the tree, with their reuploads and quality. */
export async function redownloadFiles(paths: string[]): Promise<RedownloadFile[]> {
  return unwrap(await (await client()).POST('/api/redownload/files', { body: { paths } })).files;
}

/** The channels of the models of the files: the .url links in the model folders. */
export async function redownloadChannels(paths: string[]): Promise<ModelChannel[]> {
  return unwrap(await (await client()).POST('/api/redownload/channels', { body: { paths } })).channels;
}

/** The files without a link looked for on the checked channels by the title; the cookies of every channel go along. */
export async function matchOnChannels(channels: string[], paths: string[]): Promise<ChannelsMatch> {
  const cookies: Record<string, Cookie[]> = {};
  for (const url of channels) cookies[url] = await siteCookies(url);
  return unwrap(await (await client()).POST('/api/redownload/match', { body: { channels, paths, cookies } }));
}

/** The preview on the site of a link the user entered, read without downloading; null if the site gives none. */
export async function linkPreview(url: string): Promise<string | null> {
  return unwrap(
    await (await client()).POST('/api/redownload/preview', { body: { url, cookies: await siteCookies(url) } }),
  ).thumbnail_url;
}

/** One file of a redownload; `thumbnail` — the frame or the site preview, for a file with a chosen frame. */
export type RedownloadItem = S['RedownloadItemModel'];

/**
 * Puts the files into the queue as one group with one preset, on pause only when asked; the cookies of every site
 * go along. `keepOriginal` — «Временно сохранить оригинал»: the better original waits for «Готово»; `thumbnailOnly` —
 * «Только превью»: only the preview goes into the files (tidy-reel/docs/downloader.md, section 10).
 */
export async function startRedownload(
  items: RedownloadItem[],
  preset: RunPreset,
  flags: { keepOriginal: boolean; thumbnailOnly: boolean; priority: number; paused: boolean },
): Promise<void> {
  const cookies: Record<string, Cookie[]> = {};
  for (const { url } of items) cookies[url] = await siteCookies(url);
  done(
    await (await client()).POST('/api/redownload', {
      body: {
        items,
        cookies,
        ...preset,
        keep_original: flags.keepOriginal,
        thumbnail_only: flags.thumbnailOnly,
        priority: flags.priority,
        paused: flags.paused,
      },
    }),
  );
}

/** Open a model folder that is linked to the channel. */
export async function channelFileStatus(url: string) {
  return unwrap(await (await client()).POST('/api/downloads/channel/file-status', { body: { url } }));
}

/** Open an existing folder linked to the channel. */
export async function showChannelFolder(url: string, folder: string): Promise<void> {
  done(await (await client()).POST('/api/downloads/channel/show', { body: { url, folder } }));
}

/** Whether an extractor knows this URL without fetching the page. */
export async function isSupportedDownloadPage(url: string): Promise<'video' | 'channel' | null> {
  return unwrap(await (await client()).GET('/api/downloads/supported-page', { params: { query: { url } } }));
}

/** Whether the installed yt-dlp already covers a user-entered domain or URL section. */
export async function isStandardDownloadSiteRule(rule: string): Promise<boolean> {
  return unwrap(await (await client()).POST('/api/downloads/supported-site-rule', { body: { rule } }));
}
