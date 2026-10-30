/** "1080p 60 FPS", "4K 30 FPS": resolutions are written as 2K and 4K (AGENTS.md, section 2). */
export function qualityText(shortSide: number | null | undefined, fps: number | null | undefined): string {
  if (!shortSide || !fps) return 'не прочиталось';
  const resolution = shortSide >= 2160 ? '4K' : shortSide >= 1440 ? '2K' : `${shortSide}p`;
  return `${resolution} ${Math.round(fps)} FPS`;
}

/** "2,5 Мбит/с" from bits per second: the bitrate decides at the same resolution and FPS (tidy-reel/docs/downloader.md, section 10). */
export function bitrateText(bitrate: number): string {
  const megabits = bitrate / 1_000_000;
  return `${megabits.toLocaleString('ru-RU', { maximumFractionDigits: megabits < 10 ? 1 : 0 })} Мбит/с`;
}
