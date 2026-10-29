import { describe, expect, it } from 'vitest';
import type { Preset } from '../api/presets';
import { presetName } from './preset-name';

const PRESETS = [
  { id: 1, name: 'По умолчанию', is_default: true, sites: [], fields: {} },
  { id: 4, name: 'YouTube', is_default: false, sites: ['YouTube'], fields: {} },
] as unknown as Preset[];

describe('presetName', () => {
  it.each([
    [4, 'YouTube'],
    [null, 'По умолчанию'],
    [9, 'По умолчанию'],
  ])('names preset %s as %s', (id, name) => {
    expect(presetName(PRESETS, id)).toBe(name);
  });
});
