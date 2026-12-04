import { describe, expect, it } from 'vitest';
import { channelActions } from './channel-buttons';

describe('channel banner buttons', () => {
  it.each([
    { subscribed: true, hasAll: true, green: 2, left: 'Скачать ещё', right: 'Подписан', mode: 'edit' },
    { subscribed: true, hasAll: false, green: 2, left: 'Скачать ещё', right: 'Подписан', mode: 'edit' },
    { subscribed: false, hasAll: true, green: 1, left: 'Скачать ещё', right: 'Подписаться', mode: 'subscribe' },
    { subscribed: false, hasAll: false, green: 0, left: 'Скачать', right: 'Подписаться', mode: 'subscribe' },
  ])('keeps the channel actions for subscribed=$subscribed and All=$hasAll', (state) => {
    const actions = channelActions(state.subscribed, state.hasAll);
    expect(actions.map(({ label }) => label)).toEqual([state.left, state.right]);
    expect(actions.map(({ mode }) => mode)).toEqual(['download', state.mode]);
    expect(actions.filter(({ success }) => success)).toHaveLength(state.green);
  });
});
