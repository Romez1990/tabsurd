import { describe, expect, it } from 'vitest';
import { clampPanelWidth, DEFAULT_PANEL_WIDTH, panelStateOf } from './panel';

describe('clampPanelWidth', () => {
  it.each([
    [500, 1600, 500],
    [200, 1600, 360],
    [1400, 1600, 1120],
    [500, 400, 360],
  ])('keeps %i px within 360 px and 70%% of a %i px window', (width, windowWidth, expected) => {
    expect(clampPanelWidth(width, windowWidth)).toBe(expected);
  });
});

describe('panelStateOf', () => {
  it('reads a stored state and falls back to the default for anything else', () => {
    expect(panelStateOf({ isExpanded: true, width: 520 })).toEqual({ isExpanded: true, width: 520 });
    expect(panelStateOf(undefined)).toEqual({ isExpanded: false, width: DEFAULT_PANEL_WIDTH });
    expect(panelStateOf({ isExpanded: 'yes', width: -3 })).toEqual({ isExpanded: false, width: DEFAULT_PANEL_WIDTH });
  });
});
