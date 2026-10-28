import { describe, expect, it } from 'vitest';
import { serverLamp } from './lamps';

describe('serverLamp', () => {
  it.each([
    ['online', 'green', false],
    ['offline', 'yellow', false],
    ['lost', 'red', true],
    ['revoked', 'red', true],
    ['not_connected', 'gray', false],
  ] as const)('burns %s as %s, blinking %s', (status, color, isBlinking) => {
    expect(serverLamp('local', status)).toMatchObject({ color, isBlinking });
  });

  it('is gray and steady before the status is read', () => {
    expect(serverLamp('sync', undefined)).toEqual({
      color: 'gray',
      isBlinking: false,
      text: 'Сервер синхронизации: проверяется…',
    });
  });
});
