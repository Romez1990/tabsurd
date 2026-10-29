import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useState } from 'react';
import {
  formatInterest,
  type GroupKind,
  type GroupReport,
  likeChannel,
  listVideos,
  type QueueStart,
  SympathyControl,
  type VideoReport,
  type WatchFilter,
} from '@/entities/watch';
import { errorText, formatCount } from '@/shared/lib';
import { usePaging } from '@/shared/ui';
import { VideoRow } from './VideoRow';

/** How many a list takes from the service at once (`_MAX_PAGE` of the service); the pages are made here. */
export const LIST_LIMIT = 500;

/** A report loaded from the service again whenever `key` changes; `reload` after a change made here. */
export function useReport<T>(
  load: () => Promise<T>,
  key: string,
): { data: T | undefined; error: string; reload: () => void } {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [turn, setTurn] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for what `load` reads; `turn` is the reload.
  useEffect(() => {
    let current = true;
    setError('');
    load()
      .then((loaded) => current && setData(loaded))
      .catch((e: unknown) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [key, turn]);
  return { data, error, reload: useCallback(() => setTurn((t) => t + 1), []) };
}

/** A list of videos with the common panel of pages at the bottom (docs/extension/specification.md, section 2). */
export function VideoList({
  load,
  loadKey,
  queueOf,
  withDownload = false,
  empty,
  onMessage,
}: {
  load: () => Promise<VideoReport[]>;
  loadKey: string;
  /** The play queue of a list the service can repeat (vlc_tracking.md, section 3); none for the reports. */
  queueOf?: (offset: number) => QueueStart;
  withDownload?: boolean;
  empty: string;
  onMessage: (text: string) => void;
}) {
  const { data, error, reload } = useReport(load, loadKey);
  const videos = data ?? [];
  const { visible, footer } = usePaging(videos, { resetKey: loadKey });
  if (error) return <Alert severity="error">{error}</Alert>;
  if (data && videos.length === 0) return <Typography color="text.secondary">{empty}</Typography>;
  return (
    <Stack spacing={1}>
      {visible.map((video) => (
        <VideoRow
          key={video.id}
          video={video}
          queue={queueOf?.(videos.indexOf(video))}
          withDownload={withDownload}
          onMessage={onMessage}
          onChanged={reload}
        />
      ))}
      {footer}
    </Stack>
  );
}

/**
 * Models, channels, tags or categories; a click shows the most interesting videos of the group. A channel has its
 * sympathy here, as on the banner of the site; `onChanged` reloads the list after it.
 */
export function GroupList({
  groups,
  error,
  filter,
  empty,
  onMessage,
  onChanged,
}: {
  groups: GroupReport[] | undefined;
  error: string;
  filter: WatchFilter;
  empty: string;
  onMessage: (text: string) => void;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (groups && groups.length === 0) return <Typography color="text.secondary">{empty}</Typography>;
  return (
    <Stack spacing={1}>
      {(groups ?? []).map((group) => {
        const key = `${group.kind}:${group.key}`;
        return (
          <Paper key={key} variant="outlined" sx={{ px: 1.5, py: 1 }}>
            <Box onClick={() => setOpen(open === key ? null : key)} sx={{ cursor: 'pointer' }}>
              <Typography noWrap>{group.title}</Typography>
              <Typography variant="body2" color="text.secondary">
                {[
                  `Интерес ${formatInterest(group.score.interest)}`,
                  formatCount(group.videos_opened, ['видео открыто', 'видео открыто', 'видео открыто']),
                  formatCount(group.videos_watched, ['просмотрено', 'просмотрено', 'просмотрено']),
                  NOVELTY[group.novelty ?? ''],
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Typography>
            </Box>
            {group.channel_id !== null && (
              <Box sx={{ maxWidth: 320, pt: 0.5 }}>
                <SympathyControl
                  label="Симпатия к каналу"
                  value={group.channel_sympathy}
                  onChange={(sympathy) =>
                    void likeChannel(group.channel_id as number, sympathy)
                      .then(onChanged)
                      .catch((e: unknown) => onMessage(errorText(e)))
                  }
                />
              </Box>
            )}
            <Collapse in={open === key} unmountOnExit>
              <Box sx={{ pt: 1 }}>
                <VideoList
                  load={() =>
                    listVideos({
                      ...filter,
                      groupKind: group.kind as GroupKind,
                      groupKey: group.key,
                      limit: LIST_LIMIT,
                      offset: 0,
                    })
                  }
                  loadKey={`${key}:${JSON.stringify(filter)}`}
                  empty="Видео нет"
                  onMessage={onMessage}
                />
              </Box>
            </Collapse>
          </Paper>
        );
      })}
    </Stack>
  );
}

const NOVELTY: Record<string, string> = {
  seeks_new: 'ищу новое',
  rewatches: 'пересматриваю любимое',
  both: 'и новое, и любимое',
};
