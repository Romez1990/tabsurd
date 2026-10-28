import { describe, expect, it } from 'vitest';
import { formatPosition, formatSympathy, formatWatched, openedText, profileText, vlcText } from './format';

describe('viewing texts', () => {
  it.each([
    [20, 'меньше минуты'],
    [23 * 60, '23 мин'],
    [65 * 60, '1 ч 5 мин'],
    [120 * 60, '2 ч'],
  ])('shows %i seconds watched as %s', (seconds, text) => {
    expect(formatWatched(seconds)).toBe(text);
  });

  it('tells how often a video was opened and watched', () => {
    expect(openedText(5, 23 * 60)).toBe('Открывали 5 раз, смотрели 23 мин');
    expect(vlcText(3, 12 * 60)).toBe('в VLC 3 раза, 12 мин');
  });

  it('writes the sympathy with a comma and the position as on a player', () => {
    expect(formatSympathy(7.5)).toBe('7,5');
    expect(formatPosition(768)).toBe('12:48');
    expect(formatPosition(3723)).toBe('1:02:03');
  });

  it('names the profiles and nothing for an unknown one', () => {
    expect(profileText('watches_long')).toBe('смотрю подолгу');
    expect(profileText(null)).toBeNull();
  });
});
