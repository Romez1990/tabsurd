import { bitrateText, qualityText } from '@/entities/download';
import type { LocalServiceSchemas } from '@/shared/api';
import { displayPath } from '@/shared/lib';

type Quality = LocalServiceSchemas['QualityModel'];

/**
 * The line of a found duplicate (docs/extension/pages/downloads.md, section 1): the path of the archive video and the
 * resolution, FPS and bitrate of both.
 */
export function duplicateLine(data: LocalServiceSchemas['DuplicateFoundModel']): string {
  return `В архиве: ${displayPath(data.path)} · старое ${quality(data.old)}, новое ${quality(data.new)}`;
}

function quality(video: Quality | null): string {
  if (!video) return qualityText(null, null);
  return `${qualityText(video.short_side, video.fps)} ${bitrateText(video.bitrate)}`;
}
