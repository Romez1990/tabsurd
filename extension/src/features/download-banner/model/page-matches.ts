import { useEffect, useState } from 'react';
import { isLiveTab, listSaved, savedItemPageUrl, savedTitle, watchSaved } from '@/entities/saved';
import { browser } from '@/shared/browser';
import { openNextTab } from '@/shared/tab-opening';

export type PageMatch = { key: string; label: string; inside?: boolean; open: () => Promise<unknown> };

/** Same page without fragments and common tracking parameters (popup.md). */
export function pageMatchKey(value: string): string {
  try {
    const url = new URL(value);
    url.hash = '';
    for (const name of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|dclid|msclkid|igshid)$/i.test(name)) url.searchParams.delete(name);
    }
    url.searchParams.sort();
    return url.href;
  } catch {
    return value;
  }
}

/** Snapshot of open and saved occurrences with a separate action for each matching tab. */
export async function loadPageMatches() {
  const [tabs, saved] = await Promise.all([browser.tabs.query({}), listSaved()]);
  const windows = new Map([...new Set(tabs.map((tab) => tab.windowId))].map((id, index) => [id, index + 1]));
  return (url: string, originId?: number, selection?: ReadonlySet<number>): PageMatch[] => {
    const key = pageMatchKey(url);
    const opened = tabs.flatMap((tab) => {
      const id = tab.id;
      if (id === undefined || id === originId || !tab.url || pageMatchKey(tab.url) !== key) return [];
      const inside = selection?.has(id) ?? false;
      return [
        {
          key: `open-${id}`,
          inside,
          label: `${inside ? 'В наборе на сохранение' : 'Открыта'} · ${tab.title || tab.url} · окно ${windows.get(tab.windowId)}, вкладка ${tab.index + 1}`,
          open: () => focusTab(id, tab.windowId),
        },
      ];
    });
    const stored = saved.flatMap((item) =>
      item.window.tabs.flatMap((tab, index) => {
        if (!isLiveTab(tab) || pageMatchKey(tab.url) !== key) return [];
        return [
          {
            key: `saved-${item.id}-${index}`,
            label: `Сохранена · ${savedTitle(item)} · вкладка ${index + 1}`,
            open: () => openNextTab({ url: savedItemPageUrl(item.id, tab.url, index) }),
          },
        ];
      }),
    );
    return [...opened, ...stored];
  };
}

/** Load one lookup for all rows rendered by a surface. */
export function usePageMatches() {
  const [find, setFind] = useState<Awaited<ReturnType<typeof loadPageMatches>>>();
  useEffect(() => {
    return watchPageMatches((lookup) => setFind(() => lookup));
  }, []);
  return find;
}

/** Refresh a consumer when the list of open or saved matches changes. */
export function watchPageMatches(onChange: (lookup: Awaited<ReturnType<typeof loadPageMatches>>) => void): () => void {
  let alive = true;
  const update = () =>
    void loadPageMatches()
      .then((lookup) => {
        if (alive) onChange(lookup);
      })
      .catch(console.error);
  update();
  const unwatch = watchSaved(update);
  browser.tabs.onCreated.addListener(update);
  browser.tabs.onMoved.addListener(update);
  browser.tabs.onAttached.addListener(update);
  browser.tabs.onRemoved.addListener(update);
  const changed = (_id: number, change: { url?: string | undefined; title?: string | undefined }) => {
    if (change.url || change.title) update();
  };
  browser.tabs.onUpdated.addListener(changed);
  return () => {
    alive = false;
    unwatch();
    browser.tabs.onCreated.removeListener(update);
    browser.tabs.onMoved.removeListener(update);
    browser.tabs.onAttached.removeListener(update);
    browser.tabs.onRemoved.removeListener(update);
    browser.tabs.onUpdated.removeListener(changed);
  };
}

async function focusTab(id: number, windowId: number) {
  const window = await browser.windows.get(windowId);
  await Promise.all([
    browser.tabs.update(id, { active: true }),
    browser.windows.update(windowId, { focused: true, ...(window.state === 'minimized' ? { state: 'normal' } : {}) }),
  ]);
}
