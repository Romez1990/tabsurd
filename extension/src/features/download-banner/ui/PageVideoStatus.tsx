import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import Button from '@mui/material/Button';
import { purple } from '@mui/material/colors';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { type Check, type KnownDownload, showChannelFolder, showKnownDownload } from '@/entities/download';
import { displayPath, errorText } from '@/shared/lib';

/** Shared download state and folder actions for the popup and site banner (site_page.md, section 3). */
export function PageVideoStatus({
  url,
  status,
  check,
  onOpen,
  onError,
}: {
  url: string;
  status: KnownDownload | null;
  check?: Check | null;
  onOpen?: () => void;
  onError: (message: string) => void;
}) {
  const stage = status?.queue_stage;
  const downloaded = status ? status.downloaded : check?.downloaded;
  const channelUrl = check?.video.channel_url;
  const run = (action: Promise<void>) => void action.catch((error: unknown) => onError(errorText(error)));
  const label =
    stage === 'compression'
      ? 'В очереди сжатия'
      : stage === 'download' || status?.queued
        ? 'В очереди'
        : stage === 'original_waiting'
          ? 'Ожидается удаление оригинала'
          : status?.no_music
            ? 'Без музыки'
            : downloaded
              ? 'Уже скачано'
              : null;
  const inQueue = label === 'В очереди' || label === 'В очереди сжатия';
  return (
    <Stack spacing={0.5} sx={{ minWidth: 0 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {label && (
          <Typography
            component="span"
            variant="body2"
            title={status?.queued ?? downloaded ?? undefined}
            sx={{
              color: inQueue
                ? purple[600]
                : stage === 'original_waiting'
                  ? 'warning.main'
                  : label === 'Уже скачано'
                    ? 'success.main'
                    : 'text.primary',
            }}
          >
            {label}
            {status?.paused && ' · На паузе'}
          </Typography>
        )}
        {downloaded && !inQueue && (
          <Button size="small" startIcon={<FolderOpenIcon />} onClick={() => run(showKnownDownload(url))}>
            Показать в папке
          </Button>
        )}
        {!label && status && onOpen && (
          <Button size="small" variant="contained" onClick={onOpen}>
            Скачать видео
          </Button>
        )}
      </Stack>
      {channelUrl && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Link href={channelUrl} target="_blank" rel="noreferrer">
            {check.video.channel || channelUrl}
          </Link>
          {check.channel_folders.map((folder) => (
            <Button
              key={folder}
              size="small"
              title={displayPath(folder)}
              startIcon={<FolderOpenIcon />}
              onClick={() => run(showChannelFolder(channelUrl, folder))}
            >
              Показать в папке
            </Button>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
