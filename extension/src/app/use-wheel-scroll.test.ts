import { describe, expect, it } from 'vitest';
import { wheelScrollLeft } from './use-wheel-scroll';

function strip(scrollWidth: number, scrollLeft = 0, clientWidth = 100) {
  return { scrollWidth, scrollLeft, clientWidth };
}

describe('wheelScrollLeft', () => {
  it('scrolls down the wheel to the right and up to the left', () => {
    expect(wheelScrollLeft(strip(300, 50), 0, 40)).toBe(90);
    expect(wheelScrollLeft(strip(300, 50), 0, -40)).toBe(10);
  });

  it('follows the touchpad when it moves sideways', () => {
    expect(wheelScrollLeft(strip(300, 50), -30, 5)).toBe(20);
  });

  it('stops at the edges', () => {
    expect(wheelScrollLeft(strip(300, 150), 0, 100)).toBe(200);
    expect(wheelScrollLeft(strip(300, 10), 0, -100)).toBe(0);
  });

  it('leaves the wheel to the page when the strip does not move', () => {
    expect(wheelScrollLeft(strip(100), 0, 40)).toBeNull();
    expect(wheelScrollLeft(strip(300, 0), 0, -40)).toBeNull();
    expect(wheelScrollLeft(strip(300, 200), 0, 40)).toBeNull();
  });
});
