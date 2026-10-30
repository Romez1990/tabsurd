/** An answer of the service for the panel: still awaited, failed, or the data. */
export type Load<T> = 'loading' | 'failed' | { data: T };

/** What a section shows (docs/extension/pages/player.md, section 3). */
export type SectionState = 'loading' | 'failed' | 'ready';

/** The data of an answer, or null while it is awaited or failed. */
export function loaded<T>(load: Load<T>): T | null {
  return typeof load === 'object' ? load.data : null;
}

/** A section built of several answers: loading while any is awaited, failed only when all failed. */
export function sectionState(...loads: Load<unknown>[]): SectionState {
  if (loads.includes('loading')) return 'loading';
  if (loads.every((load) => load === 'failed')) return 'failed';
  return 'ready';
}
