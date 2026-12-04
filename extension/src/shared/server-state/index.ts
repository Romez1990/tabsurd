import { watchSession } from '@/shared/session-state';

export type ServerKind = 'local' | 'sync';
export type ServerStatus = 'not_connected' | 'online' | 'offline' | 'lost' | 'revoked';

/** One "needs your decision" case of a fallen server: which server and since when it does not answer. */
export interface ServerCase {
  server: ServerKind;
  since: number;
  /** «Заглушить» was pressed for this case. */
  muted: boolean;
}

export const SERVER_CASE_TEXT: Record<ServerKind, string> = {
  local: 'Tidy Reel перестал отвечать — перезапустите его',
  sync: 'Сервер синхронизации перестал отвечать',
};

export const SERVERS: readonly ServerKind[] = ['local', 'sync'];
export const statusKey = (server: ServerKind) => `serverStatus:${server}`;
export const caseKey = (server: ServerKind) => `serverCase:${server}`;

/** Subscribe to the common server status in extension pages (technologies.md, section 2.6.1). */
export function watchServerStatus(server: ServerKind, update: (status: ServerStatus) => void): () => void {
  const key = statusKey(server);
  return watchSession([key], (values) =>
    update((values[key] as { status?: ServerStatus } | undefined)?.status ?? 'not_connected'),
  );
}

/** Subscribe to the shared attention cases of both servers. */
export function watchServerCases(update: (cases: ServerCase[]) => void): () => void {
  const keys = SERVERS.map(caseKey);
  return watchSession(keys, (values) =>
    update(keys.flatMap((key) => (values[key] ? [values[key] as ServerCase] : []))),
  );
}
