import { qualityText } from '@/entities/download';
import type { LocalServiceSchemas } from '@/shared/api';
import { displayPath } from '@/shared/lib';

/**
 * The line of a found duplicate (docs/extension/pages/downloads.md, section 1): the path of the archive video and the
 * resolution and FPS of both.
 */
export function duplicateLine(data: LocalServiceSchemas['DuplicateFoundModel']): string {
  const old = qualityText(data.old?.short_side, data.old?.fps);
  const fresh = qualityText(data.new?.short_side, data.new?.fps);
  return `В архиве: ${displayPath(data.path)} · старое ${old}, новое ${fresh}`;
}
