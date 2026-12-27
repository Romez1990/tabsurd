/** Resolve a preview position using the file's frame rate. */
export function previewIndex(field: 'frame' | 'time', value: string, fps: number, last: number): number | null {
  if (field === 'frame') return /^\d+$/.test(value) && Number(value) <= last ? Number(value) : null;
  const match = /^(?:(\d+):([0-5]\d)|(\d{1,2})):([0-5]\d(?:\.\d{1,6})?)$/.exec(value);
  if (!match || fps <= 0) return null;
  const minutes = Number(match[2] ?? match[3]);
  if (minutes >= 60) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + minutes * 60 + Number(match[4]);
  const index = Math.round(seconds * fps);
  return index <= last ? index : null;
}

/** Keep whole-second seeks stable when the nearest frame starts just before that second. */
export function previewSeconds(index: number, fps: number): number {
  if (!fps) return 0;
  const seconds = index / fps;
  const nearest = Math.round(seconds);
  return Math.round(nearest * fps) === index ? nearest : Math.floor(seconds);
}
