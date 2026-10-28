import type { ServerKind, ServerStatus } from '@/shared/api';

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

/** Prime Time until Tidy Reel tells its state (tidy-reel/docs/plan.md, stage 8.1). */
export const PRIME_TIME_UNKNOWN: Lamp = {
  color: 'gray',
  isBlinking: false,
  text: 'Prime Time: состояние пока неизвестно',
};
