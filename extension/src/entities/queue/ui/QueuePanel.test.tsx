import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { LocalServiceSchemas } from '@/shared/api';
import { QueuePanel } from './QueuePanel';

type Freeze = LocalServiceSchemas['Freeze'];

function panel(operations: Freeze['operation'][], paused = false) {
  const freezes = operations.map((operation) => ({
    operation,
    drive: 'E:',
    free_bytes: 320 * 1024 ** 2,
    required_bytes: 850 * 1024 ** 2,
    token: operation,
  }));
  return renderToStaticMarkup(
    <QueuePanel
      freezes={freezes}
      pause={paused ? { reason: 'user', since: 'now' } : null}
      remaining=""
      onPause={() => undefined}
      onRunOnce={() => undefined}
    />,
  );
}

it('only offers attempts for operations actually waiting on space', () => {
  for (const operations of [
    [],
    ['download'],
    ['compress'],
    ['recompress'],
    ['download', 'compress'],
  ] as Freeze['operation'][][]) {
    const html = panel(operations);
    expect(html.includes('Скачать одно видео')).toBe(operations.includes('download'));
    expect(html.includes('Сжать одно видео')).toBe(operations.some((operation) => operation !== 'download'));
  }
  expect(panel(['download', 'compress'], true)).not.toContain('одно видео');
});
