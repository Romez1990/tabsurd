export interface Selection {
  groups: number[];
  jobs: number[];
  anchor?: { kind: 'groups' | 'jobs'; id: number; previous: number[] };
}
export const empty: Selection = { groups: [], jobs: [] };

/** Shift inverts the inclusive range relative to the selection before its first click. */
export function select(
  current: Selection,
  kind: 'groups' | 'jobs',
  id: number,
  order: number[],
  range: boolean,
): Selection {
  const { groups, jobs, anchor } = current;
  const start = anchor?.kind === kind ? order.indexOf(anchor.id) : -1;
  const end = order.indexOf(id);
  const finish = range && !!anchor && start >= 0 && end >= 0;
  const previous = finish ? anchor.previous : current[kind];
  const selected = new Set(previous);
  for (const key of finish ? order.slice(Math.min(start, end), Math.max(start, end) + 1) : [id]) {
    if (selected.has(key)) selected.delete(key);
    else selected.add(key);
  }
  return { groups, jobs, [kind]: [...selected], ...(range && !finish ? { anchor: { kind, id, previous } } : {}) };
}
