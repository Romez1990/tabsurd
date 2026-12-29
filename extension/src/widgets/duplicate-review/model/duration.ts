export function durationColor(seconds: number, durations: (number | null)[]) {
  const values = durations.flatMap((value) => (value === null ? [] : [Math.round(value)]));
  const longest = Math.max(...values);
  if (longest === Math.min(...values)) return 'text.secondary';
  return Math.round(seconds) === longest ? 'success.main' : 'error.main';
}
