import type { RemovalPlan } from '@/entities/watch';

/** Keeping a version requires its original. Removing the original selects the whole family. */
export function toggleVersion(plan: Pick<RemovalPlan, 'original' | 'selected' | 'videos'>, path: string) {
  const selected = new Set(plan.selected);
  if (selected.has(path)) {
    selected.delete(path);
    if (plan.original) selected.delete(plan.original);
  } else if (path === plan.original) {
    return plan.videos;
  } else {
    selected.add(path);
  }
  return plan.videos.filter((video) => selected.has(video));
}
