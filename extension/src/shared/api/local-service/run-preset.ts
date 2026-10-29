import type { LocalServiceSchemas } from './client';

/** The preset of one run: the same pair in every request that compresses (tidy-reel/docs/recompress.md, section 3). */
export interface RunPreset {
  /** The chosen preset; null — the site preset of each video (downloads) or «По умолчанию» (compression). */
  preset_id: number | null;
  /** The edits for this run; null — none. */
  preset_edits: LocalServiceSchemas['PresetFields'] | null;
}

export const NO_RUN_PRESET: RunPreset = { preset_id: null, preset_edits: null };
