import { formatDuration, formatSize, type QueueItemView } from '@/entities/queue';
import type { RecompressJob } from '@/entities/recompress';
import { displayPath } from '@/shared/lib';

export const JOB_STATES: Record<
  string,
  { label: string; color: 'default' | 'primary' | 'success' | 'error' | 'warning' }
> = {
  queued: { label: 'в очереди', color: 'default' },
  paused: { label: 'на паузе', color: 'default' },
  running: { label: 'сжимается', color: 'primary' },
  decision_waiting: { label: 'ждёт решения', color: 'warning' },
  original_waiting: { label: 'ожидается удаление оригинала', color: 'warning' },
  done: { label: 'готово', color: 'success' },
  error: { label: 'ошибка', color: 'error' },
  cancelled: { label: 'отменено', color: 'default' },
};

/** The short line under a card (docs/extension/queues.md, section 8). */
const CAPTIONS: Record<string, string> = {
  queued: 'Ждёт',
  paused: 'На паузе',
  running: 'Сжимается',
  decision_waiting: 'Ждёт решения',
  original_waiting: 'Ждёт «Готово»',
  done: 'Готово',
  error: 'Ошибка',
  cancelled: 'Отменено',
};

/** File outcome (docs/codes.md in Tidy Reel, section 1). */
const OUTCOMES: Record<string, string> = {
  compressed: 'сжато',
  source_kept: 'сжатое вышло больше, оставлен исходник',
  video_kept: 'оставлена исходная картинка, сжат звук',
  sound_only: 'перекодирован только звук',
  normalized: 'только нормализация звука',
  below_threshold: 'битрейт ниже порога, не тронут',
  silent: 'нормализовать нечего: нет звука',
};

/**
 * A compression job as the common item shows it: the same actions as a video of the download queue. A file whose
 * copy is ready waits for «Готово»: a click opens the copy, the folder button shows the original (recompress.md, 6).
 */
export function toQueueItemView(
  file: RecompressJob,
  origin: string,
  progress: number | null,
  open: () => void,
  etaSeconds: number | null = null,
): QueueItemView {
  const sizes =
    file.size_before != null && file.size_after != null
      ? `${formatSize(file.size_before)} → ${formatSize(file.size_after)}`
      : '';
  const pending = file.state === 'queued' || file.state === 'running' || file.state === 'paused';
  const state = JOB_STATES[file.state] ?? { label: file.state, color: 'default' as const };
  const waiting = file.state === 'original_waiting';
  const isError = file.state === 'error';
  const percent = progress == null ? '' : ` ${Math.round(progress * 100)}%`;
  return {
    id: file.id,
    queue: 'recompress',
    title: file.title,
    subtitle: displayPath(file.path),
    isError: false,
    thumbnailUrl: file.thumbnail_url && `${origin}${file.thumbnail_url}`,
    state: file.state,
    stateLabel: state.label,
    stateTone: state.color,
    caption: `${CAPTIONS[file.state] ?? file.state}${file.state === 'running' ? percent : ''}`,
    progress: file.state === 'done' || waiting ? 1 : progress,
    times: [file.outcome ? (OUTCOMES[file.outcome] ?? file.outcome) : '', sizes, pendingTime(file, etaSeconds)].filter(
      Boolean,
    ),
    messages: file.messages,
    isLive: pending,
    isPaused: file.state === 'paused',
    canShowInFolder: true,
    // The folder button shows the kept original while the copy waits for «Готово».
    showAction: waiting ? 'show-original' : 'show',
    canRetry: isError || file.state === 'cancelled',
    canCancel: file.can_cancel,
    cancelLabel: file.cancel_deletes_copy ? 'Отменить и удалить' : 'Отменить',
    pageUrl: null,
    open: file.state === 'done' || waiting ? open : undefined,
  };
}

/** The time of a file not finished: what is left of the running one, else the estimate made at creation. */
function pendingTime(file: RecompressJob, etaSeconds: number | null): string {
  if (file.state === 'running' && etaSeconds != null) return `сожмётся ${formatDuration(etaSeconds)}`;
  const pending = file.state === 'queued' || file.state === 'running' || file.state === 'paused';
  return pending && file.estimate_seconds ? formatDuration(file.estimate_seconds) : '';
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}
