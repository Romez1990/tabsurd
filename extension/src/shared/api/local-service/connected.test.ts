import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/config', () => ({ getSettings: async () => ({}) }));

import { serviceErrorText } from './connected';

describe('serviceErrorText', () => {
  it('takes the FastAPI detail', () => {
    expect(serviceErrorText(404, { detail: 'Файл не найден' })).toBe('Файл не найден');
  });

  it('adds the system error under the detail', () => {
    expect(
      serviceErrorText(409, { detail: 'Не удалось вшить превью в видео', system_error: 'имя занято: a.mp4' }),
    ).toBe('Не удалось вшить превью в видео (имя занято: a.mp4)');
  });

  it('falls back to the status', () => {
    expect(serviceErrorText(500, undefined)).toBe('Ошибка 500');
  });
});

it('shows the HTTP status alongside download failures', () => {
  expect(serviceErrorText(502, { detail: 'Сбой' }, { showStatus: true })).toBe('HTTP 502: Сбой');
  expect(serviceErrorText(502, undefined, { showStatus: true })).toBe('HTTP 502');
});
