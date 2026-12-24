import { beforeEach, expect, it, vi } from 'vitest';
import {
  checkChannel,
  checkVideo,
  folderHistory,
  libraryRoots,
  listFolders,
  popupDefaults,
  readPageCheck,
  requestPageCheck,
} from '@/entities/download';
import { loadPresets } from '@/features/recompress-presets';
import { isChannelEmpty, prepareForm } from './prepare';

vi.mock('@/entities/download', () => ({
  popupDefaults: vi.fn(async () => null),
  checkChannel: vi.fn(),
  checkVideo: vi.fn(),
  folderHistory: vi.fn(),
  listFolders: vi.fn(),
  libraryRoots: vi.fn(),
  readPageCheck: vi.fn(),
  requestPageCheck: vi.fn(),
}));
vi.mock('@/features/recompress-presets', () => ({ loadPresets: vi.fn() }));

const url = 'https://example.com/video';
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadPresets).mockResolvedValue([]);
});

it('recovers the queued model even when the page check missed it', async () => {
  const model = 'D:\\Library\\Alice';
  vi.mocked(checkVideo).mockResolvedValue({ models: [] as string[], video: { url } } as Awaited<
    ReturnType<typeof checkVideo>
  >);
  vi.mocked(libraryRoots).mockResolvedValue([{ name: 'Library', path: 'D:\\Library' }]);
  vi.mocked(listFolders).mockResolvedValue({ parent: null, folders: [{ name: 'Alice', path: model, kind: 'model' }] });
  vi.mocked(popupDefaults).mockResolvedValue({ folder: `${model}\\Dance` } as Awaited<
    ReturnType<typeof popupDefaults>
  >);
  expect(await prepareForm(url, 'video', undefined)).toMatchObject({ previousModel: model });
});

it.each(['presets', 'roots'])('starts independent work together and waits when %s arrive last', async (last) => {
  vi.mocked(checkVideo).mockResolvedValue({ video: { url } } as Awaited<ReturnType<typeof checkVideo>>);
  const roots = Promise.withResolvers<never[]>();
  const presets = Promise.withResolvers<never[]>();
  vi.mocked(loadPresets).mockReturnValue(presets.promise);
  vi.mocked(libraryRoots).mockReturnValue(roots.promise);
  const ready = vi.fn();
  const result = prepareForm(url, 'video', undefined).then(ready);
  expect(checkVideo).toHaveBeenCalledWith(url);
  expect(folderHistory).toHaveBeenCalledOnce();
  expect(loadPresets).toHaveBeenCalledOnce();
  const [firstResponse, lastResponse] = last === 'roots' ? [presets, roots] : [roots, presets];
  firstResponse.resolve([]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(ready).not.toHaveBeenCalled();
  lastResponse.resolve([]);
  await result;
  expect(ready).toHaveBeenCalledOnce();
});

it.each(['video', 'channel'] as const)('uses the current %s check for the originating tab', async (kind) => {
  const common = { models: [], found_by: null, folder: null, downloaded: null };
  const data =
    kind === 'video'
      ? {
          ...common,
          channel_folders: [],
          video: {
            url,
            site: null,
            video_id: null,
            title: null,
            channel: null,
            channel_url: null,
            published_at: null,
            duration: null,
          },
        }
      : {
          ...common,
          title: 'Channel',
          videos: null,
          matching: null,
          present: null,
          missing: null,
          no_music: null,
          new_videos: null,
          to_trash: null,
          channel_url: url,
        };
  vi.mocked(readPageCheck).mockResolvedValue({ url, kind, expiresAt: Date.now() + 1000, data });
  expect((await prepareForm(url, kind, 7)).check).toBe(data);
  expect(readPageCheck).toHaveBeenCalledWith(7, url, kind);
  expect(requestPageCheck).not.toHaveBeenCalled();
});

it('retries a failed check and skips video folders for a channel', async () => {
  vi.mocked(requestPageCheck).mockRejectedValueOnce(new Error('offline'));
  await expect(prepareForm(url, 'channel', 5)).rejects.toThrow('offline');
  vi.mocked(requestPageCheck).mockResolvedValue({ title: 'Channel' } as Awaited<ReturnType<typeof requestPageCheck>>);
  await prepareForm(url, 'channel', 5);
  expect(requestPageCheck).toHaveBeenCalledTimes(2);
  expect(libraryRoots).not.toHaveBeenCalled();
  expect(checkChannel).not.toHaveBeenCalled();
});

it('allows streaming and trash-only channels but blocks an empty selection', () => {
  expect(isChannelEmpty(null)).toBe(false);
  expect(isChannelEmpty({ matching: null, to_trash: null })).toBe(false);
  expect(isChannelEmpty({ matching: 0, to_trash: 3 })).toBe(false);
  expect(isChannelEmpty({ matching: 1, to_trash: 0 })).toBe(false);
  expect(isChannelEmpty({ matching: 0, to_trash: 0 })).toBe(true);
});
