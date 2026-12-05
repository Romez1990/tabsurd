import { isLiveTab, type SavedItem } from '@/entities/saved';
import type { LocalServiceSchemas } from '@/shared/api';

/** What the "Trash" page lists (docs/extension/pages/trash.md): saved records and tabs, queue groups, subscriptions. */
export type TrashEntry =
  | { kind: 'saved'; key: string; title: string; place: string; deletedAt: number; id: string }
  | { kind: 'tab'; key: string; title: string; place: string; deletedAt: number; id: string; index: number }
  | {
      kind: 'group';
      key: string;
      title: string;
      place: string;
      deletedAt: number;
      queue: 'downloads' | 'recompress';
      jobs: TrashedGroup['jobs'];
      id: number;
    }
  | { kind: 'subscription'; key: string; title: string; place: string; deletedAt: number; id: number }
  | { kind: 'moment'; key: string; title: string; place: string; deletedAt: number; id: number };

type TrashedGroup = LocalServiceSchemas['TrashedGroupModel'];
type TrashedSubscription = LocalServiceSchemas['TrashedSubscriptionModel'];
type TrashedMoment = LocalServiceSchemas['TrashedMomentModel'];

/** All entries, the most recently deleted first. The tabs of a record in the trash come back with it, so they are not listed. */
export function trashEntries(
  saved: readonly SavedItem[],
  groups: readonly TrashedGroup[],
  subscriptions: readonly TrashedSubscription[],
  moments: readonly TrashedMoment[] = [],
): TrashEntry[] {
  const entries: TrashEntry[] = [
    ...saved.flatMap(savedEntries),
    ...groups.map(
      (g): TrashEntry => ({
        kind: 'group',
        key: `group:${g.queue}:${g.id}`,
        title: g.title,
        place: g.queue === 'downloads' ? 'Очередь скачивания' : 'Очередь сжатия',
        deletedAt: Date.parse(g.deleted_at),
        queue: g.queue,
        jobs: g.jobs,
        id: g.id,
      }),
    ),
    ...subscriptions.map(
      (s): TrashEntry => ({
        kind: 'subscription',
        key: `subscription:${s.id}`,
        title: s.title,
        place: 'Подписки',
        deletedAt: Date.parse(s.deleted_at),
        id: s.id,
      }),
    ),
    ...moments.map(
      (m): TrashEntry => ({
        kind: 'moment',
        key: `moment:${m.id}`,
        title: `Момент ${m.label} — ${m.title}`,
        place: 'Лучшие моменты',
        deletedAt: Date.parse(m.deleted_at),
        id: m.id,
      }),
    ),
  ];
  return entries.sort((a, b) => b.deletedAt - a.deletedAt);
}

function savedEntries(item: SavedItem): TrashEntry[] {
  const name = item.title || item.window.tabs[0]?.title || item.window.tabs[0]?.url || '';
  if (item.deletedAt !== undefined)
    return [
      {
        kind: 'saved',
        key: `saved:${item.id}`,
        title: name,
        place: item.kind === 'window' ? 'Сохранённые, окно' : 'Сохранённые, группа',
        deletedAt: item.deletedAt,
        id: item.id,
      },
    ];
  return item.window.tabs.flatMap((tab, index): TrashEntry[] =>
    isLiveTab(tab)
      ? []
      : [
          {
            kind: 'tab',
            key: `tab:${item.id}:${index}`,
            title: tab.title || tab.url,
            place: `Сохранённые, «${name}»`,
            deletedAt: tab.deletedAt!,
            id: item.id,
            index,
          },
        ],
  );
}
