import type { BannerState } from './state';

/** The shared priority of video statuses (site_page.md, section 3). */
export function videoStatusLabel(status: NonNullable<BannerState['status']>): string | null {
  const stage = status.queue_stage;
  const downloaded = status.downloaded;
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
