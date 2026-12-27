import { formatPosition } from './format';

/** First frame on or after the requested instant. The last entry is EOF. */
function lowerBound(times: number[], seconds: number): number {
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if ((times[mid] ?? 0) < seconds - 0.0000005) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function chosenIndex(seconds: number, fps: number, times?: number[] | null): number {
  if (!times) return Math.floor(seconds * fps);
  const next = lowerBound(times, seconds);
  return Math.max(0, next - Number((times[next] ?? 0) > seconds));
}

/** Resolve a preview position using the file's frame rate. */
export function previewIndex(
  field: 'frame' | 'time',
  value: string,
  fps: number,
  last: number,
  times?: number[] | null,
): number | null {
  if (field === 'frame') return /^\d+$/.test(value) && Number(value) <= last ? Number(value) : null;
  const match = /^(?:(\d+):([0-5]\d)|(\d{1,2})):([0-5]\d(?:\.\d{1,6})?)$/.exec(value);
  if (!match || fps <= 0) return null;
  const minutes = Number(match[2] ?? match[3]);
  if (minutes >= 60) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + minutes * 60 + Number(match[4]);
  const index = times ? lowerBound(times, seconds) : Math.round(seconds * fps);
  return index <= last ? index : null;
}

/** Keep whole-second seeks stable when the nearest frame starts just before that second. */
export function previewSeconds(index: number, fps: number): number {
  if (!fps) return 0;
  const seconds = index / fps;
  const nearest = Math.round(seconds);
  return Math.round(nearest * fps) === index ? nearest : Number(seconds.toFixed(6));
}

export function previewTime(index: number, fps: number, times?: number[] | null): string {
  const seconds = times?.[index] ?? previewSeconds(index, fps);
  const fraction = seconds.toFixed(6).split('.')[1]?.replace(/0+$/, '');
  return fraction ? `${formatPosition(seconds)}.${fraction}` : formatPosition(seconds);
}

/** End bounds are exclusive in the preset, inclusive in the picker. */
export function boundaryIndex(text: string, end: boolean, fps: number, count: number, times?: number[] | null): number {
  if (!text) return end ? count - 1 : 0;
  const value = text.replace(/^-/, '');
  if (times && !value.endsWith('f')) {
    const seconds = value.split(':').reduce((a, b) => a * 60 + Number(b), 0);
    const at = text.startsWith('-') ? (times[count] ?? 0) - seconds : seconds;
    return Math.max(0, Math.min(count - 1, lowerBound(times, at) - Number(end)));
  }
  const n = value.endsWith('f')
    ? Number(value.slice(0, -1))
    : Math.round(value.split(':').reduce((a, b) => a * 60 + Number(b), 0) * fps);
  return Number.isFinite(n)
    ? Math.min(count - 1, Math.max(0, (text.startsWith('-') ? count - n : n) - Number(end)))
    : 0;
}
