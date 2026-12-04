import { createContext, useContext, useLayoutEffect } from 'react';

interface TabTitleState {
  section: string;
  needsDecision: boolean;
}

interface TabTitleOptions {
  detail?: string | undefined;
  query?: string | null;
}

export const TabTitleContext = createContext<TabTitleState>({ section: 'Tabsurd', needsDecision: false });

/** Update the Chrome tab title (docs/extension/specification.md, section 2.1). */
export function useBrowserTabTitle(options: TabTitleOptions = {}) {
  const title = formatBrowserTabTitle(useContext(TabTitleContext), options);
  useLayoutEffect(() => {
    document.title = title;
  }, [title]);
}

/** Format the current section, with a leading query on the search page. */
export function formatBrowserTabTitle({ section, needsDecision }: TabTitleState, { detail, query }: TabTitleOptions) {
  return [query?.trim(), section, detail, needsDecision ? 'требуется решение' : undefined, 'Tabsurd']
    .filter(Boolean)
    .join(' — ');
}
