import type { DownloadJob } from '@/entities/download';
import { formatDuration, formatSize, type QueueItemView } from '@/entities/queue';
import { displayPath } from '@/shared/lib';

/** Queue states in Russian (tidy-reel/docs/downloader.md, sections 2 and 9). */
export const STATES: Record<string, { label: string; color: 'default' | 'primary' | 'success' | 'error' | 'warning' }> =
  {
    counting: { label: 'подсчитывается…', color: 'primary' },
    queued: { label: 'в очереди', color: 'default' },
    paused: { label: 'на паузе', color: 'default' },
    downloading: { label: 'качается', color: 'primary' },
    checking_music: { label: 'проверяется музыка', color: 'primary' },
    checking_duplicates: { label: 'проверка на дубликаты', color: 'primary' },
    compression_queued: { label: 'В очереди сжатия', color: 'default' },
    compressing: { label: 'сжимается', color: 'primary' },
    original_waiting: { label: 'ожидается удаление оригинала', color: 'warning' },
    decision_waiting: { label: 'ждёт решения', color: 'warning' },
    done: { label: 'готово', color: 'success' },
    error: { label: 'ошибка', color: 'error' },
    cancelled: { label: 'отменено', color: 'default' },
    no_music: { label: 'без музыки', color: 'warning' },
  };

/** The short line under a card (docs/extension/queues.md, section 8). */
const CAPTIONS: Record<string, string> = {
  counting: 'Подсчёт…',
  queued: 'Ждёт',
  paused: 'На паузе',
  downloading: 'Скачивается',
  checking_music: 'Проверка музыки',
  checking_duplicates: 'Проверка на дубликаты',
  compression_queued: 'В очереди сжатия',
  compressing: 'Сжимается',
  original_waiting: 'Ждёт «Готово»',
  decision_waiting: 'Ждёт решения',
  done: 'Готово',
  cancelled: 'Отменено',
  no_music: 'Без музыки',
};

const ACTIVE = new Set([
  'counting',
  'queued',
  'paused',
  'downloading',
  'checking_music',
  'checking_duplicates',
  'compression_queued',
  'compressing',
]);
/** A video that waits, is paused or is at work: it can be paused and cancelled (tidy-reel/docs/local_service/local_service.md, 7.5.0). */
const LIVE = new Set([
  'queued',
  'paused',
  'downloading',
  'checking_music',
  'checking_duplicates',
  'compression_queued',
  'compressing',
]);
/** The video has a file the folder button can show: the result, or the downloaded one while it is compressed. */
const HAS_FILE = new Set([
  'done',
  'original_waiting',
  'decision_waiting',
  'compression_queued',
  'compressing',
  'checking_duplicates',
]);
/** The video has a result to play and to show in the folder. */
export const PLAYABLE = new Set(['done', 'original_waiting']);
/** The new video is compressed: its path is final, "Keep the new one" is available (tidy-reel/docs/downloader.md, section 5.1). */
export const COMPRESSED = new Set(['done', 'original_waiting']);

/** A video of the queue as the common item shows it. */
export function videoView(download: DownloadJob, open: () => void): QueueItemView {
  const state = STATES[download.state] ?? { label: download.state, color: 'default' as const };
  const isError = download.state === 'error';
  const playable = PLAYABLE.has(download.state);
  const percent = download.progress == null ? '' : ` ${Math.round(download.progress * 100)}%`;
  const caption = isError
    ? `Ошибка: ${download.error?.text ?? ''}`
    : `${CAPTIONS[download.state] ?? download.state}${download.state === 'downloading' || download.state === 'compressing' ? percent : ''}`;
  return {
    id: download.id,
    title: download.title ?? download.url,
    subtitle: download.error?.text ?? displayPath(download.file_path ?? download.folder),
    isError,
    thumbnailUrl: download.thumbnail_url,
    state: download.state,
    stateLabel: state.label,
    stateTone: state.color,
    caption,
    progress: playable ? 1 : download.progress,
    times: [...videoTimes(download), ...(download.published_at ? [download.published_at] : [])],
    messages: download.messages,
    isLive: LIVE.has(download.state),
    isPaused: download.state === 'paused',
    hasFile: Boolean(download.file_path) && HAS_FILE.has(download.state),
    // With the kept original, the folder button shows it: the compressed one is what a click plays.
    showAction: download.state === 'original_waiting' ? 'show-original' : 'show',
    canRetry: isError || download.state === 'cancelled',
    canCancel:
      download.cancel_action === undefined ? isError || LIVE.has(download.state) : download.cancel_action !== null,
    cancelLabel: download.cancel_action === 'delete' ? 'Отменить и удалить' : 'Отменить',
    pageUrl: download.url,
    open: playable ? open : undefined,
  };
}

/**
 * Video time: while downloading, the remainder from yt-dlp; while compressing, the remainder by the share done;
 * otherwise the compression estimate, which comes from the site duration.
 */
export function videoTimes(d: DownloadJob): string[] {
  const times: string[] = [];
  if (d.state === 'downloading' && d.eta_seconds != null) times.push(`скачается ${formatDuration(d.eta_seconds)}`);
  if (d.state === 'compressing' && d.eta_seconds != null) {
    times.push(`сожмётся ${formatDuration(d.eta_seconds)}`);
  } else if (ACTIVE.has(d.state) && d.compress_seconds != null && d.compress_bytes != null) {
    const time = formatDuration(d.compress_seconds);
    const size = formatSize(d.compress_bytes);
    times.push(d.compress_approximate ? `сжатие ${time}, ≈ ${size} (приблизительно)` : `сжатие ${time}, ≈ ${size}`);
  }
  return times;
}
