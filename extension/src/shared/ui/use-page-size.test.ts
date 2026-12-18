import { expect, it } from 'vitest';
import { withPageSize } from './use-page-size';

it.each(['', '?page_size=0', '?page_size=-1', '?page_size=1.5', '?page_size=abc'])(
  'defaults invalid or missing sizes (%s)',
  (query) => {
    expect(withPageSize(`#saved${query}`)).toBe('#saved?page_size=50');
  },
);

it('keeps the chosen size across filters and page changes', () => {
  expect(withPageSize('#downloads?filter=errors,done&page=2', '#downloads?page_size=501')).toBe(
    '#downloads?filter=errors,done&page=2&page_size=501',
  );
});
