import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { FormError } from './FormError';

it('takes no space without an error', () => {
  expect(renderToStaticMarkup(<FormError message="" />)).toBe('');
});

it('keeps the error and retry action at the bottom of the scroll area', () => {
  const html = renderToStaticMarkup(<FormError message="HTTP 502" onRetry={() => {}} />);
  expect(html).toContain('position:sticky');
  expect(html).toContain('bottom:0');
  expect(html).toContain('HTTP 502');
  expect(html).toContain('Повторить');
});
