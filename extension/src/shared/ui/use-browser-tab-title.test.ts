import { describe, expect, it } from 'vitest';
import { formatBrowserTabTitle } from './use-browser-tab-title';

describe('formatBrowserTabTitle', () => {
  it.each([
    [{ query: '  танец  ' }, 'танец — Поиск — Tabsurd'],
    [{ query: '  ' }, 'Поиск — Tabsurd'],
    [{ query: null }, 'Поиск — Tabsurd'],
  ] as const)('formats the search query %j', (options, expected) => {
    expect(formatBrowserTabTitle({ section: 'Поиск', needsDecision: false }, options)).toBe(expected);
  });

  it('keeps the active view and the queue decision together', () => {
    expect(formatBrowserTabTitle({ section: 'Скачивание', needsDecision: true }, { detail: 'Подписки' })).toBe(
      'Скачивание — Подписки — требуется решение — Tabsurd',
    );
  });

  it('uses the section alone when details are cleared', () => {
    expect(formatBrowserTabTitle({ section: 'Дубликаты', needsDecision: false }, {})).toBe('Дубликаты — Tabsurd');
  });
});
