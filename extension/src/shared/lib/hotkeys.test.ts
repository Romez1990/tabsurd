import { describe, expect, it } from 'vitest';
import { hotkeyTitle, matchesHotkey } from './hotkeys';

const hotkey = { keys: ['ArrowDown', 'KeyJ'], shown: '↓ J', label: 'выбор', run: () => undefined };
const event = (init: Partial<KeyboardEvent>) =>
  ({ key: '', code: '', ctrlKey: false, altKey: false, metaKey: false, ...init }) as KeyboardEvent;

describe('matchesHotkey', () => {
  it('takes a key by name or by physical code, so a Russian layout works', () => {
    expect(matchesHotkey(event({ key: 'ArrowDown' }), hotkey)).toBe(true);
    expect(matchesHotkey(event({ key: 'о', code: 'KeyJ' }), hotkey)).toBe(true);
    expect(matchesHotkey(event({ key: 'k', code: 'KeyK' }), hotkey)).toBe(false);
  });

  it('leaves the browser combinations alone', () => {
    expect(matchesHotkey(event({ key: 'j', code: 'KeyJ', ctrlKey: true }), hotkey)).toBe(false);
    expect(matchesHotkey(event({ key: 'j', code: 'KeyJ', altKey: true }), hotkey)).toBe(false);
  });
});

describe('hotkeyTitle', () => {
  it('writes the key after the name', () => {
    expect(hotkeyTitle('Удалить', 'Del')).toBe('Удалить — Del');
  });
});
