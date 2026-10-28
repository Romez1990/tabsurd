/** "1080p 60 FPS", "4K 30 FPS": resolutions are written as 2K and 4K (AGENTS.md, section 2). */
export function qualityText(shortSide: number | null | undefined, fps: number | null | undefined): string {
  if (!shortSide || !fps) return 'не прочиталось';
  const resolution = shortSide >= 2160 ? '4K' : shortSide >= 1440 ? '2K' : `${shortSide}p`;
  return `${resolution} ${Math.round(fps)} FPS`;
}
