import { expect, it } from 'vitest';
import {
  automaticCensored,
  censoredPath,
  chooseCensored,
  groupCensored,
  isKept,
  keepOnly,
  suffixError,
} from './censored';

const files = [
  { id: 7, path: 'D:/Z/Clip.mp4' },
  { id: 5, path: 'D:/A/clip.mp4' },
  { id: 3, path: 'D:/A/other.mp4' },
];
const first = 'D:/Z/Clip_censored.mp4';
const extra = 'D:/Z/Clip_censored (short).webm';
const second = 'd:\\A\\clip_CENSORED.mp4';
const target = 'D:/A/clip.mp4';
const choices = [second, extra, first].map((source, i) => ({
  source,
  version: source,
  suffix: `_${i}`,
  signature: String(i),
}));
const versions = groupCensored(files, choices);

it('groups by directory and stem, prioritizing the plain version in each column', () => {
  expect(versions.map(({ original, choice }) => [original, choice.source])).toEqual([
    [7, first],
    [7, extra],
    [5, second],
  ]);
});

it.each([
  [7, first],
  [5, second],
  [3, first],
  [0, first],
] as const)('keeps one censored version for original %i without changing file signatures', (id, expected) => {
  const plan = automaticCensored(versions, id);
  expect(plan.filter(isKept)).toHaveLength(1);
  expect(plan.map(({ choice }) => choice)).toEqual(
    [choices[2], choices[1], choices[0]].map((choice) => ({
      ...choice,
      version: expected,
      suffix: '',
    })),
  );
});

it('ignores deselected originals and handles an empty family', () => {
  const remaining = groupCensored(files.slice(1), choices.slice(0, 1));
  expect(automaticCensored(remaining, 7)[0]?.choice.source).toBe(second);
  expect(automaticCensored([], 7)).toEqual([]);
});

it('reserves an occupied output name for the subgroup that owns it', () => {
  const plan = automaticCensored(versions, 7);
  const split = chooseCensored(plan, second, second, target);
  expect(split.filter(isKept).map(({ choice }) => choice.suffix)).toEqual(['_1', '']);
  expect(plan[0]?.choice.suffix).toBe('');
  const redirected = chooseCensored(split, extra, second, target);
  expect(redirected[1]?.choice.version).toBe(second);
  expect(redirected.filter(isKept)).toHaveLength(2);
  const merged = chooseCensored(redirected, second, first, target);
  expect(merged).toEqual(plan);
});

it('discards all suffixes when keeping only another version and preserves its extension', () => {
  const split = chooseCensored(automaticCensored(versions, 5), extra, extra, target);
  const only = keepOnly(split, extra);
  expect(only.every(({ choice }) => choice.version === extra && !choice.suffix)).toBe(true);
  expect(censoredPath(target, only[1]!.choice)).toBe('D:/A/clip_censored.webm');
});

it('rejects duplicate or invalid suffixes and permits a distinct one', () => {
  const split = chooseCensored(automaticCensored(versions, 5), first, first, target);
  const choice = split[0]!.choice;
  expect(suffixError(split, choice, target)).toBe('');
  expect(suffixError(split, { ...choice, suffix: '' }, target)).toContain('разные');
  expect(suffixError(split, { ...choice, suffix: '/bad' }, target)).toContain('недопустимые');
});
