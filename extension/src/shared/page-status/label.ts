import type { BannerState } from './state';

/** The queue owning the job can differ from its current stage (site_page.md, section 3). */
export function videoJobLink(status: NonNullable<BannerState['status']>): string | null {
  return status.job_queue && status.job_id ? `#${status.job_queue}?job=${status.job_id}` : null;
}

/** The shared priority of video statuses (site_page.md, section 3). */
export function videoStatusLabel(status: NonNullable<BannerState['status']>): string | null {
  const stage = status.queue_stage;
  const downloaded = status.downloaded;
  if (!stage && !status.queued && status.reupload) return 'Перезалив';
  return stage === 'compression'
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
}
