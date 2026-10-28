import type { PrimeTimeStatus, ServerKind, ServerStatus } from '@/shared/api';

/** How a lamp of the header burns (docs/extension/technologies.md, section 2.6.4). */
export type LampColor = 'green' | 'yellow' | 'red' | 'gray';

export interface Lamp {
  color: LampColor;
  /** Only red blinks: a breakage to go and look at. */
  isBlinking: boolean;
  /** The tooltip: the name and the state in words. */
  text: string;
}

const COLORS: Record<ServerStatus, LampColor> = {
  online: 'green',
  offline: 'yellow',
  lost: 'red',
  revoked: 'red',
  not_connected: 'gray',
};

const TEXTS: Record<ServerKind, Record<ServerStatus | 'unknown', string>> = {
  local: {
    online: 'Tidy Reel: работает',
    offline: 'Tidy Reel: не запущен',
    lost: 'Tidy Reel: перестал отвечать',
    revoked: 'Tidy Reel: профиль отключён в Tidy Reel',
    not_connected: 'Tidy Reel: профиль не подключён',
    unknown: 'Tidy Reel: проверяется…',
  },
  sync: {
    online: 'Сервер синхронизации: работает',
    offline: 'Сервер синхронизации: не отвечает',
    lost: 'Сервер синхронизации: перестал отвечать',
    revoked: 'Сервер синхронизации: вход истёк',
    not_connected: 'Сервер синхронизации: не настроен',
    unknown: 'Сервер синхронизации: проверяется…',
  },
};

/** The lamp of a server by its status; `undefined` is the status not read yet. */
export function serverLamp(server: ServerKind, status: ServerStatus | undefined): Lamp {
  const color = status ? COLORS[status] : 'gray';
  return { color, isBlinking: color === 'red', text: TEXTS[server][status ?? 'unknown'] };
}

const PRIME_TIME_COLORS: Record<PrimeTimeStatus, LampColor> = {
  online: 'green',
  offline: 'yellow',
  vlc_unreachable: 'red',
  lost: 'red',
};

const PRIME_TIME_TEXTS: Record<PrimeTimeStatus | 'unknown', string> = {
  online: 'Prime Time: работает',
  offline: 'Prime Time: не запущен',
  vlc_unreachable: 'Prime Time: VLC запущен, но не отвечает',
  lost: 'Prime Time: перестал работать',
  unknown: 'Prime Time: нет связи с Tidy Reel',
};

/**
 * The lamp of Prime Time: its state comes from Tidy Reel, so while Tidy Reel is not `online` nothing
 * is known about it and the lamp is gray.
 */
export function primeTimeLamp(local: ServerStatus | undefined, status: PrimeTimeStatus | null): Lamp {
  const known = local === 'online' ? status : null;
  const color = known ? PRIME_TIME_COLORS[known] : 'gray';
  return { color, isBlinking: color === 'red', text: PRIME_TIME_TEXTS[known ?? 'unknown'] };
}
