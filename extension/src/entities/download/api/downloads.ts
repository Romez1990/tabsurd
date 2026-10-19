import { connectedClient, type LocalServiceClient, type LocalServiceSchemas, serviceErrorText } from '@/shared/api';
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
export type Group = S['GroupModel'];
export type Download = S['DownloadModel'];
export type DownloadsSnapshot = S['DownloadsSnapshot'];
export type DownloadQueue = S['DownloadQueueModel'];
export type GroupSummary = S['GroupSummaryModel'];
export type DownloadItem = S['DownloadItemModel'];
export type DownloadItems = S['DownloadItemsModel'];
export type Filters = S['FiltersModel'];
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

/** How to queue: "Temporarily keep the original" and "Start the queue" (docs/extension/pages/downloads.md, section 0). */
export interface EnqueueOptions {
  keepOriginal: boolean;
  start: boolean;
  musicOnly?: boolean;
}

export type GroupAction = 'pause' | 'resume' | 'cancel' | 'up' | 'down' | 'delete';

export type DownloadAction =
  | 'cancel'
  | 'retry'
  | 'skip'
  | 'open'
  | 'show'
  | 'show-original'
  | 'up'
  | 'down'
  | 'original-open'
  | 'original-done';

/** Access to site cookies: requested on a button click. */
export function requestCookieAccess(url: string): Promise<boolean> {
  return browser.permissions.request({ permissions: ['cookies'], origins: [`${new URL(url).origin}/*`] });
}

/** What the service knows about a video by its address, without contacting the site. */
export type KnownDownload = S['KnownResponse'];

export async function knownDownload(url: string): Promise<KnownDownload> {
  return unwrap(await (await client()).POST('/api/downloads/known', { body: { url } }));
}

/** Shows the downloaded video of the page in Explorer; the service refuses if there is no file. */
export async function showKnownDownload(url: string): Promise<void> {
  done(await (await client()).POST('/api/downloads/known/show', { body: { url } }));
}

/** The id of the subscription to the channel at this address, or null (docs/extension/pages/site_page.md). */
export async function knownSubscription(url: string): Promise<number | null> {
  return unwrap(await (await client()).POST('/api/subscriptions/known', { body: { url } })).id;
}

/** Service response or an error with a readable text. */
function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.data === undefined) throw new Error(serviceErrorText(result.response.status, result.error));
  return result.data;
}

async function client(): Promise<LocalServiceClient> {
  const c = await connectedClient();
  if (!c) throw new NotConnectedError();
  return c;
}

export async function checkVideo(url: string): Promise<Check> {
  return unwrap(
    await (await client()).POST('/api/downloads/check', { body: { url, cookies: await siteCookies(url) } }),
  );
}

/** Site cookies of the address; empty without site access (the service tries without them). */
export async function siteCookies(url: string): Promise<Cookie[]> {
  const parsed = parseUrl(url);
  if (!parsed) return [];
  const origin = `${parsed.origin}/*`;
  if (!(await browser.permissions.contains({ permissions: ['cookies'], origins: [origin] }))) return [];
  const cookies = await browser.cookies.getAll({ url });
  return cookies.map((c) => ({
    domain: c.domain,
    name: c.name,
    value: c.value,
    path: c.path,
    secure: c.secure,
    expirationDate: c.expirationDate ?? null,
  }));
}

/** Channel before queueing: video count and how many pass the filters; the service keeps the channel list for 10 minutes (tidy-reel/docs/downloader.md, section 6.0). */
export async function checkChannel(
  url: string,
  filters: Filters = { from_end: false, music_only: false },
): Promise<ChannelCheck> {
  return unwrap(
    await (await client()).POST('/api/downloads/channel/check', {
      body: { url, cookies: await siteCookies(url), filters },
    }),
  );
}

export async function enqueueVideo(
  url: string,
  folder: string,
  title: string | null,
  presetEdits: Record<string, unknown> | null,
  options: EnqueueOptions,
): Promise<Group> {
  const body = {
    url,
    folder,
    title,
    preset_edits: presetEdits,
    cookies: await siteCookies(url),
    music_only: options.musicOnly ?? false,
    keep_original: options.keepOriginal,
    start: options.start,
  };
  return unwrap(await (await client()).POST('/api/downloads', { body }));
}

/** A channel is queued at once without waiting for the list: a group showing "counting…". */
export async function enqueueChannel(
  url: string,
  folder: string,
  filters: Filters,
  presetEdits: Record<string, unknown> | null,
  options: EnqueueOptions,
): Promise<Group> {
  const body = {
    url,
    folder,
    filters,
    preset_edits: presetEdits,
    cookies: await siteCookies(url),
    keep_original: options.keepOriginal,
    start: options.start,
  };
  return unwrap(await (await client()).POST('/api/downloads/channel', { body }));
}

export async function subscribe(
  url: string,
  folder: string,
  filters: Filters,
  presetEdits: Record<string, unknown> | null,
  onlyNew: boolean,
): Promise<Subscription> {
  const body = {
    channel_url: url,
    folder,
    filters,
    preset_edits: presetEdits,
    only_new: onlyNew,
    cookies: await siteCookies(url),
  };
  return unwrap(await (await client()).POST('/api/subscriptions', { body }));
}

/** Next video with a message of `kind` (`decision`, `unread`, `errors`) after `after`, wrapping around. */
export async function nextItem(
  kind: string,
  after: number | null,
  filters: readonly string[],
): Promise<{ id: number; page: number } | null> {
  return unwrap(
    await (await client()).GET('/api/downloads/items/next', {
      params: { query: { kind, after, filter: filters.join(',') } },
    }),
  );
}

export async function pauseQueue(paused: boolean): Promise<void> {
  done(await (await client()).PUT('/api/downloads/pause', { body: { paused } }));
}

function done(result: { error?: unknown; response: Response }): void {
  if (!result.response.ok) throw new Error(serviceErrorText(result.response.status, result.error));
}

export async function readMessage(id: number): Promise<void> {
  done(
    await (await client()).POST('/api/downloads/messages/{message_id}/read', { params: { path: { message_id: id } } }),
  );
}

/** Archive video from a duplicate message: open, show in folder, VLC from the timestamp. */
export async function messageAction(id: number, action: 'open' | 'show' | 'play'): Promise<void> {
  const c = await client();
  const path = { params: { path: { message_id: id } } };
  if (action === 'open') return done(await c.POST('/api/downloads/messages/{message_id}/open', path));
  if (action === 'show') return done(await c.POST('/api/downloads/messages/{message_id}/show', path));
  done(await c.POST('/api/downloads/messages/{message_id}/play', path));
}

/** Decision on "Duplicate found" (tidy-reel/docs/downloader.md, section 5.1). */
export async function decideDuplicate(id: number, keep: 'old' | 'new' | 'both'): Promise<void> {
  done(
    await (await client()).POST('/api/downloads/{download_id}/duplicate', {
      params: { path: { download_id: id } },
      body: { keep },
    }),
  );
}

/** Cookies of one site the service asked for over the WebSocket (`need_cookies`); it keeps them only in memory. */
export async function sendSiteCookies(url: string): Promise<void> {
  done(await (await client()).POST('/api/downloads/cookies', { body: { sites: { [url]: await siteCookies(url) } } }));
}

export async function groupAction(id: number, action: GroupAction): Promise<void> {
  const c = await client();
  const path = { params: { path: { group_id: id } } };
  if (action === 'pause' || action === 'resume')
    return done(
      await c.POST('/api/downloads/groups/{group_id}/pause', { ...path, body: { paused: action === 'pause' } }),
    );
  if (action === 'cancel') return done(await c.POST('/api/downloads/groups/{group_id}/cancel', path));
  if (action === 'delete') return done(await c.DELETE('/api/downloads/groups/{group_id}', path));
  done(await c.POST('/api/downloads/groups/{group_id}/move', { ...path, body: { steps: action === 'up' ? -1 : 1 } }));
}

export async function downloadAction(id: number, action: DownloadAction): Promise<void> {
  const c = await client();
  const path = { params: { path: { download_id: id } } };
  if (action === 'up' || action === 'down')
    return done(
      await c.POST('/api/downloads/{download_id}/move', { ...path, body: { steps: action === 'up' ? -1 : 1 } }),
    );
  if (action === 'show-original')
    return done(
      await c.POST('/api/downloads/{download_id}/show', { params: { ...path.params, query: { which: 'original' } } }),
    );
  const routes = {
    cancel: '/api/downloads/{download_id}/cancel',
    retry: '/api/downloads/{download_id}/retry',
    skip: '/api/downloads/{download_id}/skip',
    open: '/api/downloads/{download_id}/open',
    show: '/api/downloads/{download_id}/show',
    'original-open': '/api/downloads/{download_id}/original/open',
    'original-done': '/api/downloads/{download_id}/original/done',
  } as const;
  done(await c.POST(routes[action], path));
}

export async function categories(): Promise<string[]> {
  return unwrap(await (await client()).GET('/api/library/categories'));
}

export async function createModel(category: string, channelUrl: string, name: string): Promise<string> {
  const folder = unwrap(
    await (await client()).POST('/api/library/models', { body: { category, channel_url: channelUrl, name } }),
  ).folder;
  if (!folder) throw new Error('Сервис не создал папку');
  return folder;
}

/** Models whose folder name holds the query, for "Add to a model…"; nothing for an empty query. */
export async function searchModels(query: string, limit = 20): Promise<ModelMatch[]> {
  return unwrap(await (await client()).GET('/api/library/models/search', { params: { query: { query, limit } } }));
}

/** Subfolders of a folder of the main libraries, or the libraries themselves without a path (the folder browser). */
export async function listFolders(path?: string): Promise<FolderListing> {
  return unwrap(await (await client()).GET('/api/library/folders', { params: { query: { path: path ?? null } } }));
}

/** Suggestions for the folder inside a model: `path` is what is typed from the model; `signal` cancels the request. */
export async function modelFolders(model: string, path: string, signal: AbortSignal): Promise<FolderHint[]> {
  return unwrap(
    await (await client()).GET('/api/library/models/folders', { params: { query: { model, path } }, signal }),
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
