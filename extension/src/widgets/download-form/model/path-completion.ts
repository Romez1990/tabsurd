/** With autoHighlight the first option is active even before the list reports its index. */
export function pathCompletion(
  event: Pick<KeyboardEvent, 'key' | 'shiftKey'>,
  options: readonly { path: string }[],
  index: string | undefined,
) {
  const close = event.key === 'Enter';
  if (!close && (event.key !== 'Tab' || event.shiftKey)) return null;
  const active = options[Number(index ?? 0)];
  if (!active) return null;
  return { path: active.path, value: close ? active.path : `${active.path}/`, close };
}
