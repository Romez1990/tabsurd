import { useEffect } from 'react';
import { browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { useVisibleState } from '@/shared/ui';

/**
 * The live status of the two servers the extension works with (docs/extension/technologies.md,
 * section 2.6.1): the local Tidy Reel service (`local`) and the sync server (`sync`). One module for
 * both: the states and the alarm are the same, only the way of checking differs. The background
 * script keeps the states in `chrome.storage.session`; pages, the popup and the banners read them
 * through `useServerStatus` and follow `storage.onChanged`.
 */

export type ServerKind = 'local' | 'sync';
export type ServerStatus = 'not_connected' | 'online' | 'offline' | 'lost' | 'revoked';

/** One "needs your decision" case of a fallen server: which server and since when it does not answer. */
export interface ServerCase {
  server: ServerKind;
  since: number;
  /** «Заглушить» was pressed for this case. */
  muted: boolean;
}

/** The state of the background script's WebSocket with the local service, reported by `service-events`. */
export type LocalSocketState = 'online' | 'down' | 'rejected';

interface StoredStatus {
  status: ServerStatus;
  /** The server was `online` in this run of Chrome: a later silence is `lost`, not `offline`. */
  wasOnline: boolean;
}
const SERVERS: readonly ServerKind[] = ['local', 'sync'];
// A key per server: the checks of the two servers run at the same time and must not overwrite each other.
const statusKey = (server: ServerKind) => `serverStatus:${server}`;
const caseKey = (server: ServerKind) => `serverCase:${server}`;
/** The last `notify_every_minutes` the service told about; while it did not, one minute. */
const NOTIFY_MINUTES_KEY = 'notifyEveryMinutes';
const DEFAULT_NOTIFY_MINUTES = 1;
/** Wakes the sleeping background script to recheck the servers (section 2.6.1). */
export const SERVER_ALARM = 'serverStatus';
const SYNC_CHECK_PERIOD_MS = 10 * 60 * 1000;
const lostAlarm = (server: ServerKind) => `serverLost:${server}`;
export const LOST_NOTIFICATION_PREFIX = 'serverLost:';

export const SERVER_CASE_TEXT: Record<ServerKind, string> = {
  local: 'Tidy Reel перестал отвечать — перезапустите его',
  sync: 'Сервер синхронизации перестал отвечать',
};

/** The server did not respond: not running, the port is wrong or there is no network (STYLE.md, "Errors and data"). */
export class ServerUnreachableError extends Error {
  readonly server: ServerKind;

  constructor(server: ServerKind, cause: unknown) {
    super(server === 'local' ? 'Локальный сервис Tidy Reel не отвечает' : 'Сервер синхронизации не отвечает', {
      cause,
    });
    this.server = server;
  }
}

/** Where the lost status comes from, for tests: the local service by its WebSocket and connection check. */
export function nextLocalStatus(
  socket: LocalSocketState,
  hasKey: boolean,
  wasOnline: boolean,
  connection: 'accepted' | 'rejected' | 'unreachable',
): ServerStatus {
  if (!hasKey) return 'not_connected';
  if (socket === 'online') return 'online';
  if (connection === 'rejected') return 'revoked';
  return wasOnline ? 'lost' : 'offline';
}

/** The sync server by its health answer. */
export function nextSyncStatus(configured: boolean, healthy: boolean, wasOnline: boolean): ServerStatus {
  if (!configured) return 'not_connected';
  return healthy ? 'online' : wasOnline ? 'lost' : 'offline';
}

// -- storage ---------------------------------------------------------------------------------------

async function readStatus(server: ServerKind): Promise<StoredStatus> {
  const key = statusKey(server);
  const stored = (await browser.storage.session.get(key))[key] as StoredStatus | undefined;
  return stored ?? { status: 'not_connected', wasOnline: false };
}

/** The stored status of a server, for parts without a hook (the background script). */
export async function getServerStatus(server: ServerKind): Promise<ServerStatus> {
  return (await readStatus(server)).status;
}

// Writes of one server go one after another: two checks of the same server must not interleave either.
const writes: Record<ServerKind, Promise<void>> = { local: Promise.resolve(), sync: Promise.resolve() };

function writeStatus(server: ServerKind, status: ServerStatus): Promise<void> {
  const write = writes[server].then(() => applyStatus(server, status));
  writes[server] = write.catch(() => undefined);
  return write;
}

async function applyStatus(server: ServerKind, status: ServerStatus): Promise<void> {
  const previous = await readStatus(server);
  if (previous.status === status) return;
  const next: StoredStatus = {
    status,
    wasOnline: status === 'not_connected' ? false : previous.wasOnline || status === 'online',
  };
  await browser.storage.session.set({ [statusKey(server)]: next });
  await updateLostCase(server, status);
  for (const listener of listeners) listener(server, status);
}

// -- the lost alarm --------------------------------------------------------------------------------

async function readCase(server: ServerKind): Promise<ServerCase | undefined> {
  const key = caseKey(server);
  return (await browser.storage.session.get(key))[key] as ServerCase | undefined;
}

async function updateLostCase(server: ServerKind, status: ServerStatus): Promise<void> {
  const current = await readCase(server);
  if (status === 'lost') {
    if (current) return; // The same case keeps sounding until muted or the server is back.
    const opened: ServerCase = { server, since: Date.now(), muted: false };
    await browser.storage.session.set({ [caseKey(server)]: opened });
    await browser.alarms.create(lostAlarm(server), {
      delayInMinutes: await notifyEveryMinutes(),
      periodInMinutes: await notifyEveryMinutes(),
    });
    await notifyLost(server);
    return;
  }
  if (!current) return;
  await browser.storage.session.remove(caseKey(server));
  await browser.alarms.clear(lostAlarm(server));
}

async function notifyLost(server: ServerKind): Promise<void> {
  await browser.notifications.create(`${LOST_NOTIFICATION_PREFIX}${server}:${Date.now()}`, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    title: 'Нужно ваше решение',
    message: SERVER_CASE_TEXT[server],
    buttons: [{ title: 'Заглушить' }],
  });
}

/** «Заглушить» a fallen server: the banner stays, the sound stops. A new case sounds again. */
export async function muteServerCase(server: ServerKind): Promise<void> {
  const current = await readCase(server);
  if (!current || current.muted) return;
  await browser.storage.session.set({ [caseKey(server)]: { ...current, muted: true } });
  await browser.alarms.clear(lostAlarm(server));
}

export function onServerNotificationButton(id: string): boolean {
  if (!id.startsWith(LOST_NOTIFICATION_PREFIX)) return false;
  const server = id.slice(LOST_NOTIFICATION_PREFIX.length).split(':')[0];
  if (server !== 'local' && server !== 'sync') return false;
  void muteServerCase(server);
  void browser.notifications.clear(id);
  return true;
}

export function onServerNotificationClick(id: string): boolean {
  if (!id.startsWith(LOST_NOTIFICATION_PREFIX)) return false;
  void browser.notifications.clear(id);
  void browser.tabs.create({ url: `${browser.runtime.getURL('/app.html')}#settings` });
  return true;
}

async function notifyEveryMinutes(): Promise<number> {
  const stored = (await browser.storage.local.get(NOTIFY_MINUTES_KEY))[NOTIFY_MINUTES_KEY] as number | undefined;
  return stored ?? DEFAULT_NOTIFY_MINUTES;
}

// -- the checks ------------------------------------------------------------------------------------

let localSocket: LocalSocketState = 'down';
/** False until the socket of this run of the background script says anything: the stored status may be newer. */
let socketReported = false;
let connectionCheck: 'accepted' | 'rejected' | 'unreachable' = 'unreachable';
let running = false;
/** Set while the background script runs, so that reports from this context go straight to the tracker. */
let inBackground = false;
let recheckLocal: () => void = () => undefined;
let lastSyncCheckAt = 0;
const listeners: ((server: ServerKind, status: ServerStatus) => void)[] = [];

/** The background script's WebSocket told what happened to the connection with the local service. */
export function onLocalSocket(state: LocalSocketState): void {
  localSocket = state;
  socketReported = true;
  if (!running) return;
  void applyLocal(state === 'online');
}

/**
 * A caught `ServerUnreachableError` (section 2.6.1): the client of a server believes it fell. Called
 * from pages and from the background script; the background rechecks at once.
 */
export function reportServerFailure(server: ServerKind): void {
  if (!inBackground) {
    void browser.runtime.sendMessage({ type: 'tabsurd:serverUnreachable', server }).catch(() => undefined); // No listener yet: the background script is starting.
    return;
  }
  if (server === 'sync') void checkSync();
  // The WebSocket of the background script is the check for the local service; an HTTP error alone,
  // while the socket is alive, does not prove the service fell.
  else if (localSocket !== 'online') void applyLocal();
}

/** A page or the popup just opened: check both servers now, not at the next scheduled try. */
export function requestServerCheck(server: ServerKind): void {
  if (!inBackground) {
    void browser.runtime.sendMessage({ type: 'tabsurd:serverCheck', server }).catch(() => undefined);
    return;
  }
  if (server === 'local') recheckLocal();
  else void checkSync();
}

/** `service-events` tells how to make its connection try again at once. */
export function setLocalRecheck(recheck: () => void): void {
  recheckLocal = recheck;
}

async function applyLocal(refreshNotifyMinutes = false): Promise<void> {
  const { localServiceKey, localServicePort } = await getSettings();
  if (!localServiceKey) return writeStatus('local', 'not_connected');
  // A fresh wake-up of the background script: the socket has not said anything yet, and the stored
  // status is still the truth. A down verdict comes after the socket really tried.
  if (!socketReported) return;
  if (localSocket === 'rejected' && connectionCheck === 'unreachable') {
    connectionCheck = await askConnection(localServicePort, localServiceKey);
  } else if (localSocket === 'down') {
    connectionCheck = 'unreachable';
  }
  const local = await readStatus('local');
  const status = nextLocalStatus(localSocket, Boolean(localServiceKey), local.wasOnline, connectionCheck);
  await writeStatus('local', status);
  if (refreshNotifyMinutes) void rememberNotifyMinutes(localServicePort, localServiceKey);
}

/** The socket was rejected: `GET /api/connection` tells a forgotten profile from a fallen service. */
async function askConnection(port: number, key: string): Promise<'accepted' | 'rejected' | 'unreachable'> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/connection`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    return response.status === 401 || response.status === 403 ? 'rejected' : 'accepted';
  } catch (error) {
    if (error instanceof TypeError) return 'unreachable';
    throw error;
  }
}

/** The service repeats its own alarm every `notify_every_minutes`; the extension remembers the last value. */
async function rememberNotifyMinutes(port: number, key: string): Promise<void> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/settings`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!response.ok) return;
    const minutes = ((await response.json()) as { notify_every_minutes?: number }).notify_every_minutes;
    if (typeof minutes !== 'number') return;
    await saveNotifyMinutes(minutes);
  } catch {
    // The service fell again between the checks; the next pass remembers the value.
  }
}

/** Cache the service's repeat interval for times when it cannot answer (technologies.md, section 2.6.1). */
export async function saveNotifyMinutes(minutes: number): Promise<void> {
  await browser.storage.local.set({ [NOTIFY_MINUTES_KEY]: minutes });
}

async function rescheduleLostAlarms(minutes: number): Promise<void> {
  for (const server of SERVERS) {
    const current = await readCase(server);
    if (current && !current.muted) {
      await browser.alarms.create(lostAlarm(server), { delayInMinutes: minutes, periodInMinutes: minutes });
    }
  }
}

async function checkSync(): Promise<void> {
  lastSyncCheckAt = Date.now();
  const { syncServerUrl } = await getSettings();
  if (!syncServerUrl) return writeStatus('sync', 'not_connected');
  let healthy = false;
  try {
    const response = await fetch(`${syncServerUrl.replace(/\/+$/, '')}/api/v1/health`);
    healthy = response.ok;
  } catch {
    healthy = false;
  }
  const sync = await readStatus('sync');
  await writeStatus('sync', nextSyncStatus(true, healthy, sync.wasOnline));
}

// -- the background wiring ------------------------------------------------------------------------

export type ServerTransitionListener = (server: ServerKind, status: ServerStatus) => void;

/**
 * The background script starts the tracker (section 2.6.1): the once-a-minute alarm that wakes it
 * while the WebSocket cannot, the messages of pages about failed requests and opened pages, and the
 * "Mute" buttons of the lost notifications. `onTransition` reacts to every status change, for the
 * parts that follow the servers (the banner on sites).
 */
export function startServerStatus(onTransition?: ServerTransitionListener): void {
  if (running) {
    if (onTransition) listeners.push(onTransition);
    return;
  }
  running = true;
  inBackground = true;
  if (onTransition) listeners.push(onTransition);
  void browser.alarms.create(SERVER_ALARM, { periodInMinutes: 1 });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const change = changes[NOTIFY_MINUTES_KEY];
    const minutes = change?.newValue;
    if (typeof minutes === 'number' && minutes !== (change?.oldValue ?? DEFAULT_NOTIFY_MINUTES)) {
      void rescheduleLostAlarms(minutes).catch((error) => console.error('Could not reschedule server alarms', error));
    }
  });

  browser.runtime.onMessage.addListener((message: unknown) => {
    const request = message as { type?: string; server?: ServerKind } | undefined;
    if (request?.type === 'tabsurd:serverUnreachable' && request.server) reportServerFailure(request.server);
    if (request?.type === 'tabsurd:serverCheck' && request.server) requestServerCheck(request.server);
  });
  void applyLocal();
}

/**
 * The alarm of the tracker: the sleeping script wakes and reconnects its WebSocket (that is the local
 * check). The sync server is asked again only while it is not answering, not more often than every
 * 10 minutes; while it answers, the stage 7 data requests will notice its fall.
 */
export async function onServerAlarm(name: string): Promise<void> {
  if (name === SERVER_ALARM) {
    if (Date.now() - lastSyncCheckAt < SYNC_CHECK_PERIOD_MS) return;
    if ((await getServerStatus('sync')) === 'online') return;
    await checkSync();
    return;
  }
  const server = name.startsWith('serverLost:') ? name.slice('serverLost:'.length) : '';
  if (server !== 'local' && server !== 'sync') return;
  const status = await getServerStatus(server);
  if (status !== 'lost') return;
  if ((await readCase(server))?.muted) return;
  await notifyLost(server);
}

// -- the hooks -------------------------------------------------------------------------------------

/** The live status of a server, at once in every part of the extension; `undefined` before the first read. */
export function useServerStatus(server: ServerKind): ServerStatus | undefined {
  const [status, setStatus] = useVisibleState<ServerStatus | undefined>(undefined);
  useEffect(() => {
    const key = statusKey(server);
    const read = (stored: unknown) => (stored as StoredStatus | undefined)?.status ?? 'not_connected';
    void browser.storage.session.get(key).then((all) => setStatus(read(all[key])));
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'session' && key in changes) setStatus(read(changes[key]?.newValue));
    };
    browser.storage.onChanged.addListener(listener);
    checkOnPageOpen();
    return () => browser.storage.onChanged.removeListener(listener);
  }, [server, setStatus]);
  return status;
}

let pageChecked = false;

/** An opened page or popup checks both servers at once (section 2.6.1), once however many hooks it has. */
function checkOnPageOpen(): void {
  if (pageChecked) return;
  pageChecked = true;
  for (const server of SERVERS) requestServerCheck(server);
}

// -- Prime Time ------------------------------------------------------------------------------------

/**
 * The state of Prime Time as Tidy Reel tells it in the `prime_time` topic (section 2.6.4). Prime Time
 * does not talk to the extension itself: without a link with Tidy Reel nothing is known, `null`.
 */
export type PrimeTimeStatus = 'online' | 'vlc_unreachable' | 'offline' | 'lost';
const PRIME_TIME_KEY = 'primeTimeStatus';

/** The background script keeps the last state of the topic; `null` when the socket is down. */
export async function savePrimeTimeStatus(status: PrimeTimeStatus | null): Promise<void> {
  await browser.storage.session.set({ [PRIME_TIME_KEY]: status });
}

/** The live state of Prime Time; `null` — nothing is known. */
export function usePrimeTimeStatus(): PrimeTimeStatus | null {
  const [status, setStatus] = useVisibleState<PrimeTimeStatus | null>(null);
  useEffect(() => {
    const read = (stored: unknown) => (stored as PrimeTimeStatus | null | undefined) ?? null;
    void browser.storage.session.get(PRIME_TIME_KEY).then((all) => setStatus(read(all[PRIME_TIME_KEY])));
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'session' && PRIME_TIME_KEY in changes) setStatus(read(changes[PRIME_TIME_KEY]?.newValue));
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, [setStatus]);
  return status;
}

/** The fallen servers for the "Needs your decision" banner (docs/extension/queues.md, section 4). */
export function useServerCases(): ServerCase[] {
  const [cases, setCases] = useVisibleState<ServerCase[]>([]);
  useEffect(() => {
    const keys = SERVERS.map(caseKey);
    const reload = () =>
      void browser.storage.session
        .get(keys)
        .then((all) => setCases(keys.flatMap((k) => (all[k] ? [all[k] as ServerCase] : []))));
    reload();
    const listener = (changes: Record<string, unknown>, area: string) => {
      if (area === 'session' && keys.some((k) => k in changes)) reload();
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, [setCases]);
  return cases;
}
