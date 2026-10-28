import { describe, expect, it } from 'vitest';
import { primeTimeLamp, serverLamp } from './lamps';

describe('primeTimeLamp', () => {
  it.each([
    ['online', 'green', false],
    ['offline', 'yellow', false],
    ['vlc_unreachable', 'red', true],
    ['lost', 'red', true],
  ] as const)('burns %s as %s, blinking %s', (status, color, isBlinking) => {
    expect(primeTimeLamp('online', status)).toMatchObject({ color, isBlinking });
  });

  it('is gray while Tidy Reel is not online, whatever was told before', () => {
    expect(primeTimeLamp('lost', 'online')).toEqual({
      color: 'gray',
      isBlinking: false,
      text: 'Prime Time: нет связи с Tidy Reel',
    });
    expect(primeTimeLamp('online', null).color).toBe('gray');
  });
});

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
