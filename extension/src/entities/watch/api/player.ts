import { connectedClient, type LocalServiceClient, type LocalServiceSchemas, serviceErrorText } from '@/shared/api';
import { NotConnectedError } from './watch';

/**
 * What the player asks of the local service (docs/extension/pages/player.md; tidy-reel/docs/local_service/
 * local_service.md, sections 7.2 and 7.8): the card of the video, VLC control, the best moments, the preview frame and
 * the actions with the file.
 */
type S = LocalServiceSchemas;
export type PlaybackQueue = S['PlaybackQueue'];
export type QueueCommand = S['QueueCommand'];
export type QueueSource = S['Continuation'];

export async function readPlaybackQueue(): Promise<PlaybackQueue> {
  return unwrap(await (await client()).GET('/api/watch/player/queue'));
}

export async function queuePositions(): Promise<S['Candidate'][]> {
  return unwrap(await (await client()).GET('/api/watch/player/queue/positions'));
}

export async function editPlaybackQueue(body: QueueCommand): Promise<PlaybackQueue> {
  return unwrap(await (await client()).POST('/api/watch/player/queue', { body }));
}
export type VideoCard = S['VideoCardModel'];
export type VideoDetail = S['VideoDetailModel'];
export type NowPlaying = S['NowPlayingSnapshot'];
export type Moment = S['MomentModel'];
export type MomentsChange = S['MomentsResponse'];
/** A censored version that did not change with the open file (tidy-reel/docs/hot_moments.md, section 2.1). */
export type MomentsWarning = S['MomentsWarningModel'];
export type FrameInfo = S['ThumbnailFrameInfo'];
export type FrameVersion = S['ThumbnailFrameVersion'];

export async function videoCard(videoId: number): Promise<VideoCard> {
  return unwrap(
    await (await client()).GET('/api/watch/videos/{video_id}/card', { params: { path: { video_id: videoId } } }),
  );
}

/** The scores, the sympathy and the channel of the video for all time. */
export async function videoDetail(videoId: number): Promise<VideoDetail> {
  return unwrap(
    await (await client()).GET('/api/watch/videos/{video_id}', { params: { path: { video_id: videoId } } }),
  );
}

export async function seekPlayer(seconds: number): Promise<void> {
  done(await (await client()).POST('/api/watch/player/seek', { body: { seconds } }));
}

/** «Повтор»: VLC plays the video round and round, the queue waits. */
export async function loopPlayer(loop: boolean): Promise<void> {
  done(await (await client()).PUT('/api/watch/player/loop', { body: { loop } }));
}

/** «Дальше» and «Назад»; no queue any more — false, the buttons go away (player.md, section 2). */
export async function stepPlayer(direction: 'next' | 'previous'): Promise<boolean> {
  const path = direction === 'next' ? '/api/watch/player/next' : '/api/watch/player/previous';
  const result = await (await client()).POST(path);
  if (result.response.status === 404) return false;
  done(result);
  return true;
}

/** «Добавить текущий момент»: the file is renamed; closer than 2 s to a recorded one — `existing` is that one. */
export async function addMoment(fileId: number, seconds: number): Promise<MomentsChange> {
  return unwrap(
    await (await client()).POST('/api/files/{file_id}/moments', {
      params: { path: { file_id: fileId } },
      body: { seconds: Math.floor(seconds) },
    }),
  );
}

/** The moment goes to the trash; `trash_id` of the answer is what «Отменить» restores. */
export async function removeMoment(fileId: number, seconds: number): Promise<MomentsChange> {
  return unwrap(
    await (await client()).DELETE('/api/files/{file_id}/moments/{seconds}', {
      params: { path: { file_id: fileId, seconds } },
    }),
  );
}

export async function showFile(fileId: number): Promise<void> {
  done(await (await client()).POST('/api/files/{file_id}/show', { params: { path: { file_id: fileId } } }));
}

export type RemovalPlan = S['RemovalPlan'];

/** Omitting confirmation only previews the current consequences. */
export async function playerRemoval(fileId: number, body: S['RemovalRequest'] = {}): Promise<RemovalPlan> {
  return unwrap(
    await (await client()).POST('/api/files/{file_id}/removal', {
      params: { path: { file_id: fileId } },
      body,
    }),
  );
}

export async function makeMainReupload(fileId: number, site: string, videoId: string): Promise<void> {
  done(
    await (await client()).POST('/api/files/{file_id}/reuploads/main', {
      params: { path: { file_id: fileId } },
      body: { site, video_id: videoId },
    }),
  );
}

/** «Отметить как перезалив и объединить»: a confirmed duplicate, the other file goes to the Windows trash. */
export async function previewPlayerMerge(
  fileId: number,
  other: number,
  keep: 'this' | 'other',
): Promise<S['MergePreview']> {
  return unwrap(
    await (await client()).POST('/api/files/{file_id}/merge/preview', {
      params: { path: { file_id: fileId } },
      body: { other, keep },
    }),
  );
}
export async function mergeFiles(
  fileId: number,
  other: number,
  keep: 'this' | 'other',
  confirmation: string,
): Promise<void> {
  done(
    await (await client()).POST('/api/files/{file_id}/merge', {
      params: { path: { file_id: fileId } },
      body: { other, keep, confirmation },
    }),
  );
}

export async function frameInfo(fileId: number, token?: string): Promise<FrameInfo> {
  return unwrap(
    await (await client()).GET('/api/files/{file_id}/thumbnail-frame', {
      params: { path: { file_id: fileId }, query: token ? { token } : {} },
    }),
  );
}

/** One frame as a picture address for `<img>`; the caller revokes it. */
export async function frameUrl(fileId: number, index: number, token?: string): Promise<string> {
  const result = await (await client()).GET('/api/files/{file_id}/frame', {
    params: { path: { file_id: fileId }, query: token ? { index, token } : { index } },
    parseAs: 'blob',
  });
  if (!result.data) throw new Error(serviceErrorText(result.response.status, result.error));
  return URL.createObjectURL(result.data as Blob);
}

/**
 * «Сохранить»: the frame goes into the file as its preview, and at the same time into the versions in `applyTo`
 * (tidy-reel/docs/recompress.md, section 2.13.1).
 */
export async function chooseFrame(fileId: number, index: number, applyTo: number[]): Promise<void> {
  done(
    await (await client()).PUT('/api/files/{file_id}/thumbnail-frame', {
      params: { path: { file_id: fileId } },
      body: { index, apply_to: applyTo },
    }),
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

export type FoundFile = S['FoundVideo'];

/** Archive videos whose name has the text: the choice of «Отметить как перезалив и объединить». */
export async function findFilesByName(text: string): Promise<FoundFile[]> {
  return unwrap(
    await (await client()).POST('/api/files/search', {
      body: {
        query: { op: 'term', field: 'name', text, phrase: false },
        sort: 'relevance',
        direction: 'desc',
        page: 0,
        page_size: 20,
      },
    }),
  ).videos;
}
