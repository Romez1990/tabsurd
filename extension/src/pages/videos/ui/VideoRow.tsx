import DownloadIcon from '@mui/icons-material/Download';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import {
  formatInterest,
  formatWatched,
  likeVideo,
  playFile,
  profileText,
  type QueueStart,
  SympathyControl,
  type VideoReport,
  WatchMapBar,
} from '@/entities/watch';
import { requestDownloadForm } from '@/features/download-banner';
import { openPageAt } from '@/features/watch-tracking';
import { serviceOrigin } from '@/shared/api';
import { browser } from '@/shared/browser';
import { useSettings } from '@/shared/config';
import { displayPath, errorText, formatCount } from '@/shared/lib';
import { Thumbnail } from '@/shared/ui';

/**
 * One video of the viewing pages (docs/extension/pages/videos.md, section 1): the preview, the title, where it is,
 * the interest and how it was watched, the watch map. A click plays a downloaded video in VLC (with the play queue of
 * the list, when the list has one) and opens the page of one from the browser.
 */
export function VideoRow({
  video,
  queue,
  withDownload = false,
  onMessage,
  onChanged,
}: {
  video: VideoReport;
  queue?: QueueStart | undefined;
  withDownload?: boolean;
  onMessage: (text: string) => void;
  onChanged: () => void;
}) {
  const fileId = video.file_id;
  const settings = useSettings();
  // The preview of a file is a signed address of the service without the host; og:image is a full one.
  const thumbnail = video.thumbnail_url?.startsWith('/')
    ? settings && `${serviceOrigin(settings.localServicePort)}${video.thumbnail_url}`
    : video.thumbnail_url;
  const report = (e: unknown) => onMessage(errorText(e));
  const open = (background: boolean) => {
    if (fileId !== null) void playFile(fileId, null, queue).catch(report);
    else if (video.url) void browser.tabs.create({ url: video.url, active: !background });
  };
  const pick = (seconds: number) => {
    if (fileId !== null) void playFile(fileId, seconds, queue).catch(report);
    else if (video.url) void openPageAt(video.url, seconds).catch(report);
  };
  const profile = profileText(video.score.profile);
  const facts = [
    `Интерес ${formatInterest(video.score.interest)}`,
    formatCount(video.score.opens, ['открытие', 'открытия', 'открытий']),
    formatWatched(video.score.played_seconds),
    profile,
  ].filter(Boolean);
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1 }}>
      <Stack
        direction="row"
        spacing={1.5}
        onClick={() => open(false)}
        onAuxClick={(e) => e.button === 1 && open(true)}
        sx={{ alignItems: 'center', cursor: 'pointer' }}
      >
        <Thumbnail url={thumbnail} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap title={video.title ?? ''}>
            {video.title || video.url || displayPath(video.path ?? '')}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {[video.channel?.title, video.path ? displayPath(video.path) : video.site].filter(Boolean).join(' · ')}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {facts.join(' · ')}
          </Typography>
          <WatchMapBar videoId={video.id} lengthSeconds={0} onPick={pick} />
        </Box>
        <Box onClick={(e) => e.stopPropagation()} sx={{ width: 220, flexShrink: 0 }}>
          <SympathyControl
            label="Симпатия"
            value={video.sympathy}
            onChange={(sympathy) => void likeVideo(video.id, sympathy).then(onChanged).catch(report)}
          />
        </Box>
        {withDownload && video.url && (
          <Tooltip title="Скачать">
            <IconButton
              size="small"
              aria-label="Скачать"
              onClick={(e) => {
                e.stopPropagation();
                void requestDownloadForm(video.url as string).then(
                  (opened) => opened || onMessage('Не открылось: нажмите Alt+Shift+D на странице видео'),
                );
              }}
            >
              <DownloadIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {video.url && (
          <Tooltip title="Открыть страницу видео">
            <IconButton
              size="small"
              aria-label="Открыть страницу видео"
              onClick={(e) => {
                e.stopPropagation();
                void browser.tabs.create({ url: video.url as string });
              }}
            >
              <OpenInNewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    </Paper>
  );
}
