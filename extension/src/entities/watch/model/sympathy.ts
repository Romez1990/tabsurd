/** 5 is neutral, the same as no sympathy (tidy-reel/docs/Prime Time/watch_stats.md, section 5.2). */
export const NEUTRAL_SYMPATHY = 5;

/** Whether the sympathy says something: set and not neutral. */
export function hasSympathy(sympathy: number | null): boolean {
  return sympathy !== null && sympathy !== NEUTRAL_SYMPATHY;
}
