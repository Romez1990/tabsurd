import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChannelButtons } from './ChannelButtons';

vi.mock('@/entities/download', () => ({ showChannelFolder: vi.fn() }));

describe('channel banner buttons', () => {
  it.each([
    { subscribed: true, hasAll: true, green: 2, left: 'Скачать ещё', right: 'Подписан' },
    { subscribed: true, hasAll: false, green: 2, left: 'Скачать ещё', right: 'Подписан' },
    { subscribed: false, hasAll: true, green: 1, left: 'Скачать ещё', right: 'Подписаться' },
    { subscribed: false, hasAll: false, green: 0, left: 'Скачать', right: 'Подписаться' },
  ])('keeps one group with $green green buttons (subscribed: $subscribed, All: $hasAll)', (state) => {
    const markup = renderToStaticMarkup(
      <ChannelButtons
        url="https://example.com/channel"
        subscribed={state.subscribed}
        hasAll={state.hasAll}
        folders={state.hasAll ? ['D:/Archive/Channel'] : []}
        onOpen={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(markup.match(/role="group"/g)).toHaveLength(1);
    expect(markup.match(/<button[^>]*MuiButton-colorSuccess/g) ?? []).toHaveLength(state.green);
    expect(markup).toContain(`>${state.left}</button>`);
    expect(markup).toContain(`>${state.right}</button>`);
    expect(markup.includes('aria-label="Показать в папке"')).toBe(state.hasAll);
  });
});
