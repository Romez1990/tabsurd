import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { automaticCensored, type CensoredVersion, chooseCensored, groupCensored } from '../model/censored';
import { CensoredRow } from './CensoredRow';

const files = [
  { id: 1, path: 'D:/test/X.mp4' },
  { id: 2, path: 'D:/test/Y.mp4' },
  { id: 3, path: 'D:/test/Z.mp4' },
];
const target = 'D:/test/result.mp4';
const sources = ['D:/test/X_censored.mp4', 'D:/test/X_censored_2.mp4', 'D:/test/Y_censored.mp4'];
const choices = sources.map((source) => ({ source, version: source, suffix: '', signature: 'example' }));
const automatic = automaticCensored(groupCensored(files, choices), 2);

function render(versions: CensoredVersion[]) {
  return renderToStaticMarkup(
    <CensoredRow
      files={files}
      token="test"
      versions={versions}
      target={target}
      manual={versions !== automatic}
      change={vi.fn()}
    />,
  );
}

it('keeps the original columns, including an empty one, with play actions and no visible paths', () => {
  const html = render(automatic);
  const columns = html
    .split(/<td[^>]*>/)
    .slice(1)
    .map((column) => column.replace(/<style.*?<\/style>|<[^>]+>/gs, ''));
  expect(columns).toHaveLength(3);
  expect(columns[0]).toContain('X_censored.mp4');
  expect(columns[0]).toContain('X_censored_2.mp4');
  expect(columns[0]).toContain('Объединить с №3');
  expect(columns[1]).toContain('Y_censored.mp4');
  expect(columns[1]).toContain('Оставить');
  expect(columns[2]).toBe('—');
  expect(columns.join('')).not.toContain('D:/test');
  expect(html.match(/aria-label="Воспроизвести №/g)).toHaveLength(3);
  expect(html).not.toContain('Показать в папке');
  expect(html).not.toContain('Суффикс');
});

it('shows editable suffixes only on separately retained versions', () => {
  const html = render(chooseCensored(automatic, sources[0]!, sources[0]!, target));
  expect(html).toContain('Автовыбор');
  expect(html).toContain('result_censored_1.mp4');
  expect(html).toContain('result_censored.mp4');
  expect(html.match(/<label[^>]*>Суффикс/g)).toHaveLength(2);
});

it('omits the row when no censored versions exist', () => {
  expect(render([])).toBe('');
});
