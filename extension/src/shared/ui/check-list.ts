/**
 * The rows a click acts on (docs/extension/specification.md, section 2, «Список с галочками»): with Shift, from the
 * last clicked row to the clicked one; without Shift, or when the last clicked row is no longer shown, only the
 * clicked one.
 */
export function clickedRange<R>(rows: readonly R[], anchor: R | null, clicked: R, shift: boolean): R[] {
  const to = rows.indexOf(clicked);
  const from = anchor === null ? -1 : rows.indexOf(anchor);
  if (!shift || from === -1 || to === -1) return [clicked];
  return rows.slice(Math.min(from, to), Math.max(from, to) + 1);
}

/** The checked keys with all `keys` checked or all unchecked. */
export function setChecked<K>(checked: ReadonlySet<K>, keys: Iterable<K>, on: boolean): Set<K> {
  const next = new Set(checked);
  for (const key of keys) {
    if (on) next.add(key);
    else next.delete(key);
  }
  return next;
}
