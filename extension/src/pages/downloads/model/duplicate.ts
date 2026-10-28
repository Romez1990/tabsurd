import type { LocalServiceSchemas } from '@/shared/api';
import { displayPath } from '@/shared/lib';

type Quality = LocalServiceSchemas['QualityModel'];

/** "1080p 60 FPS", "4K 30 FPS": resolutions are written as 2K and 4K (AGENTS.md, section 2). */
export function qualityText(quality: Quality | null): string {
  if (!quality) return 'не прочиталось';
  const side = quality.short_side;
  const resolution = side >= 2160 ? '4K' : side >= 1440 ? '2K' : `${side}p`;
  return `${resolution} ${Math.round(quality.fps)} FPS`;
}

/**
 * The line of a found duplicate (docs/extension/pages/downloads.md, section 1): the path of the archive video and the
 * resolution and FPS of both.
 */
export function duplicateLine(data: LocalServiceSchemas['DuplicateFoundModel']): string {
  return `В архиве: ${displayPath(data.path)} · старое ${qualityText(data.old)}, новое ${qualityText(data.new)}`;
}
