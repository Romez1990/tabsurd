import { describe, expect, it } from 'vitest';
import { drawnMoments, invalidText, nearMoment } from './moments';

const moments = [
  { seconds: 100, label: '1:40' },
  { seconds: 110, label: '1:50' },
  { seconds: 900, label: '15:00', invalid: 'past_end' },
];

describe('moments on the map', () => {
  it('snaps to the nearest moment within 16 px on the screen', () => {
    // 600 s on 600 px: one second is one pixel.
    expect(nearMoment(moments, 104, 600, 600)?.seconds).toBe(100);
    expect(nearMoment(moments, 85, 600, 600)?.seconds).toBe(100);
    expect(nearMoment(moments, 83, 600, 600)).toBeNull();
    expect(nearMoment(moments, 106, 600, 600)?.seconds).toBe(110);
    expect(nearMoment(moments, 130, 600, 600)).toBeNull();
  });

  it('measures the distance on the screen: a narrow map snaps from further away', () => {
    expect(nearMoment(moments, 130, 600, 100)?.seconds).toBe(110);
  });

  it('does not draw a moment past the end and names what is wrong', () => {
    expect(drawnMoments(moments, 600).map((m) => m.seconds)).toEqual([100, 110]);
    expect(nearMoment(moments, 899, 600, 600)).toBeNull();
    expect(invalidText('past_end')).toBe('дальше конца видео');
    expect(invalidText(null)).toBeNull();
  });
});
