import type { Preset } from '../api/presets';

/** The name of the preset of a run; none chosen, or deleted since, is «По умолчанию» (tidy-reel recompress.md, 3). */
export function presetName(presets: readonly Preset[], presetId: number | null): string {
  const chosen = presets.find((p) => p.id === presetId) ?? presets.find((p) => p.is_default);
  return chosen?.name ?? 'По умолчанию';
}
