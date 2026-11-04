import type { LocalServiceSchemas } from '@/shared/api';

type EncodingSpeed = LocalServiceSchemas['EncodingSpeedSnapshot'];

/**
 * The «Скорость» line (docs/extension/pages/settings.md, section 4.1): the speed of encoding in % of real time;
 * with several ffmpeg — the sum and each process, «…» for one that has not reported yet.
 */
export function encodingSpeedText({ processes, total_percent }: EncodingSpeed): string {
  if (processes.length === 0) return '—';
  if (processes.every((process) => process.speed_percent === null)) return '…';
  if (processes.length === 1) return `${total_percent}% от реального времени`;
  const each = processes.map((process) => (process.speed_percent === null ? '…' : `${process.speed_percent}%`));
  return `${total_percent}% (${each.join(' + ')})`;
}
