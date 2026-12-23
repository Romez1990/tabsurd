import {
  connectedClient,
  type LocalServiceClient,
  type LocalServiceSchemas,
  playbackQuery,
  serviceErrorText,
} from '@/shared/api';

/**
 * The viewing statistics of the local service (tidy-reel/docs/local_service/local_service.md, section 7.8;
 * tidy-reel/docs/Prime Time/watch_stats.md, section 5): what is known of a page, sympathy, the watch map, opening in
 * VLC and the reports of the viewing pages.
 */
type S = LocalServiceSchemas;
export type KnownWatch = S['KnownWatchModel'];
export type VideoReport = S['VideoReportModel'];
export type GroupReport = S['GroupReportModel'];
export type WatchMap = S['WatchMapModel'];
export type QueueStart = S['QueueStart'];
export type AboutMe = S['AboutMeModel'];
export type Digest = S['DigestModel'];
export type DaySeconds = S['DaySecondsModel'];
export type GroupKind = S['GroupKind'];
export type VideoSort = S['VideoSort'];
export type WatchSource = S['Source'];
export type WatchOrigin = S['Origin'];
export type WatchKind = S['Kind'];
export type VideoInsight = 'opened_not_watched' | 'watched_not_downloaded' | 'rising' | 'forgotten';
export type GroupInsight = 'rising' | 'forgotten';

/** The filters of every report (tidy-reel/docs/Prime Time/vlc_tracking.md, section 5). */
export interface WatchFilter {
  since?: string;
  until?: string;
  source?: WatchSource[];
  origin?: WatchOrigin[];
  kind?: WatchKind[];
}

/** A page of a list. */
export interface ListPage {
  page_size: number;
  offset: number;
}

export class NotConnectedError extends Error {
  constructor() {
    super('Профиль не подключён к Tidy Reel (Настройки)');
  }
}

export async function knownWatch(url: string): Promise<KnownWatch> {
  return unwrap(await (await client()).POST('/api/watch/known', { body: { url } }));
}

/** Sympathy from 0 to 10 with a step of 0.1; `null` takes it away (watch_stats.md, section 5.2). */
export async function likeVideo(videoId: number, sympathy: number | null): Promise<void> {
  done(
    await (await client()).PUT('/api/watch/videos/{video_id}/like', {
      params: { path: { video_id: videoId } },
      body: { sympathy },
    }),
  );
}

export async function likeChannel(channelId: number, sympathy: number | null): Promise<void> {
  done(
    await (await client()).PUT('/api/watch/channels/{channel_id}/like', {
      params: { path: { channel_id: channelId } },
      body: { sympathy },
    }),
  );
}

/** The watch map for all time; `null` for a short video, which has none (watch_stats.md, section 3.5). */
export async function watchMap(videoId: number): Promise<WatchMap | null> {
  const result = await (await client()).GET('/api/watch/videos/{video_id}/map', {
    params: { path: { video_id: videoId } },
  });
  if (result.response.status === 404) return null;
  return unwrap(result);
}

/** Plays an archive file from a second; with `queue` the play queue starts (vlc_tracking.md, section 3). */
export async function playFile(fileId: number, startSeconds: number | null = null, queue?: QueueStart): Promise<void> {
  const result = await (await client()).POST('/api/files/{file_id}/play', {
    params: { path: { file_id: fileId }, query: await playbackQuery() },
    body: { start_seconds: startSeconds, queue: queue ?? null },
  });
  if (result.response.status === 404) throw new FileMovedError();
  done(result);
}

/** The file is not where the database says. */
export class FileMovedError extends Error {
  constructor() {
    super('Файл не найден');
  }
}

export interface VideoListQuery extends WatchFilter, ListPage {
  sort?: VideoSort;
  descending?: boolean;
  site?: string;
  downloaded?: boolean;
  profile?: S['Profile'];
  groupKind?: GroupKind;
  groupKey?: string;
}

export async function listVideos(query: VideoListQuery): Promise<S['VideoReportPage']> {
  const { groupKind, groupKey, ...rest } = query;
  return unwrap(
    await (await client()).GET('/api/watch/videos', {
      params: { query: { ...rest, group_kind: groupKind ?? null, group_key: groupKey ?? null } },
    }),
  );
}

export async function listGroups(
  group: GroupKind,
  query: WatchFilter & ListPage & { sort?: VideoSort },
): Promise<S['GroupReportPage']> {
  return unwrap(await (await client()).GET('/api/watch/groups', { params: { query: { group, ...query } } }));
}

export async function reportVideos(report: VideoInsight, query: WatchFilter & ListPage): Promise<S['VideoReportPage']> {
  return unwrap(await (await client()).GET('/api/watch/reports/videos', { params: { query: { report, ...query } } }));
}

export async function reportGroups(
  report: GroupInsight,
  group: GroupKind,
  query: WatchFilter & ListPage,
): Promise<S['GroupReportPage']> {
  return unwrap(
    await (await client()).GET('/api/watch/reports/groups', { params: { query: { report, group, ...query } } }),
  );
}

export async function reportCalendar(year: number, filter: WatchFilter): Promise<DaySeconds[]> {
  return unwrap(await (await client()).GET('/api/watch/reports/calendar', { params: { query: { year, ...filter } } }));
}

export async function reportHours(filter: WatchFilter): Promise<number[]> {
  return unwrap(await (await client()).GET('/api/watch/reports/hours', { params: { query: filter } }));
}

export async function reportAboutMe(filter: WatchFilter): Promise<AboutMe> {
  return unwrap(await (await client()).GET('/api/watch/reports/me', { params: { query: filter } }));
}

export async function reportDigest(period: 'week' | 'month', start: string, filter: WatchFilter): Promise<Digest> {
  return unwrap(
    await (await client()).GET('/api/watch/reports/digest', { params: { query: { period, start, ...filter } } }),
  );
}

function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.data === undefined) throw new Error(serviceErrorText(result.response.status, result.error));
  return result.data;
}

function done(result: { error?: unknown; response: Response }): void {
  if (!result.response.ok) throw new Error(serviceErrorText(result.response.status, result.error));
}

async function client(): Promise<LocalServiceClient> {
  const c = await connectedClient();
  if (!c) throw new NotConnectedError();
  return c;
}
