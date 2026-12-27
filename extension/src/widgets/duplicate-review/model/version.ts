import type { Copy } from '../api/files';

const badges = {
  video: { color: 'success', label: 'Сжато нами' },
  audio: { color: 'success', label: 'Сжат только звук' },
  checked: { color: 'info', label: 'Проверено нами' },
  unmarked: { color: 'default', label: 'Без метки' },
} as const;

export function versionBadge(processing: Copy['processing']) {
  return badges[processing] ?? badges.unmarked;
}

export function initialSource(
  field: string,
  files: Pick<Copy, 'id'>[],
  best: number | null | undefined,
  previous?: number,
) {
  if (field === 'version') return best ?? 0;
  return files[previous ?? -1]?.id ?? (field === 'sympathy' ? 0 : files.at(-1)?.id);
}
