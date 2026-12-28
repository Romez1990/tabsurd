import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { FiltersForm } from './FiltersForm';

it.each([false, true])('renders automatic duplicates independently of music (%s)', (enabled) => {
  const html = renderToStaticMarkup(
    <FiltersForm
      filters={{
        auto_duplicates: enabled,
        music_only: false,
        keep_no_music: false,
        retry_missing: false,
        from_end: false,
      }}
      onChange={vi.fn()}
    />,
  );
  expect(html).toContain('В корзину новые дубликаты');
  expect(html.includes('checked=""')).toBe(enabled);
});
