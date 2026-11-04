import { describe, expect, it } from 'vitest';
import { encodingSpeedText } from './encoding-speed';

const speeds = (...percents: (number | null)[]) => ({
  processes: percents.map((speed_percent) => ({ speed_percent })),
  total_percent: percents.reduce<number>((sum, percent) => sum + (percent ?? 0), 0),
});

describe('encodingSpeedText', () => {
  it('shows a dash when nothing is encoded', () => {
    expect(encodingSpeedText(speeds())).toBe('—');
  });

  it('shows the speed of the one ffmpeg against real time', () => {
    expect(encodingSpeedText(speeds(173))).toBe('173% от реального времени');
  });

  it('shows the sum and each process when several run', () => {
    expect(encodingSpeedText(speeds(120, 80))).toBe('200% (120% + 80%)');
    expect(encodingSpeedText(speeds(120, null))).toBe('120% (120% + …)');
  });

  it('waits while no ffmpeg has reported its speed', () => {
    expect(encodingSpeedText(speeds(null))).toBe('…');
    expect(encodingSpeedText(speeds(null, null))).toBe('…');
  });
});
