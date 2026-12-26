import { downloadAction, sendSiteCookies } from '@/entities/download';
import { saveAttention } from '@/entities/queue';
import {
  type BrowserPlayback,
  connectToService,
  FIRST_RETRY_MS,
  type NowPlayingMessage,
  onLocalSocket,
  type PlayerTopic,
  type ServiceConnection,
  type ServiceMessage,
  type ServiceTopics,
  savePrimeTimeStatus,
  setLocalRecheck,
} from '@/shared/api';
import { browser } from '@/shared/browser';

/**
 * The background script's connection with Tidy Reel (docs/extension/queues.md, section 6): the
 * "attention" topic goes into session storage for the banners and the popup, the "prime_time" topic for
 * the lamp of the header (docs/extension/technologies.md, section 2.6.4), the service asks for the
 * cookies of a site itself, the subscription events become notifications
 * (tidy-reel/docs/downloader.md, section 7). The connection is also the check of the local server
 * status (docs/extension/technologies.md, section 2.6.1): while the service is down it retries every
 * 5 seconds, then `chrome.alarms` wakes the sleeping script once a minute.
 */
export const SUBSCRIPTION_NOTIFICATION_PREFIX = 'subscription:';
const DOWNLOADED_PREFIX = `${SUBSCRIPTION_NOTIFICATION_PREFIX}downloaded:`;

let connection: ServiceConnection | null = null;
const topics: ServiceTopics = { attention: true, subscriptions: true, prime_time: true };

/**
 * Open the connection once per wake-up of the background script (queues.md, section 6).
 */
export function startServiceEvents(
  onPageStatus: (change: Extract<ServiceMessage, { page_status: unknown } | { page_watch: unknown }> | null) => void,
  onSubscriptionsChanged: () => void,
  onPlayer: (message: NowPlayingMessage) => void,
): void {
  if (connection) return;
  connection = connectToService(
    {
      onMessage: (message) => {
        if ('page_status' in message || 'page_watch' in message) onPageStatus(message);
        else if ('subscriptions' in message) onSubscriptionsChanged();
        else if ('now_playing' in message) onPlayer(message);
        else void onServiceMessage(message);
      },
      onOnline: (online) => {
        onLocalSocket(online ? 'online' : 'down');
        // Without a connection there is nothing to show: no banner, no numbers.
        if (!online) {
          onPageStatus(null);
          void saveAttention(null);
          void savePrimeTimeStatus(null);
        }
      },
      onRejected: () => {
        onPageStatus(null);
        onLocalSocket('rejected');
      },
    },
    // The background script does not back off: while it is awake, the service is rechecked every 5 seconds.
    () => FIRST_RETRY_MS,
  );
  connection.setPeriodic(false);
  setLocalRecheck(() => connection?.reopen());
  connection.subscribe({ ...topics });
}

/** Replace the shown video addresses on the existing background connection (queues.md, section 6). */
export function subscribeToPageStatuses(pages: Pick<ServiceTopics, 'page_status' | 'page_watch'>): void {
  Object.assign(topics, pages);
  connection?.subscribe({ ...topics });
}

/** Change the player's source on the background connection (player.md, section 3.1). */
export function subscribeToPlayer(topic: PlayerTopic): void {
  topics.now_playing = topic;
  connection?.subscribe({ ...topics });
}

export function setPlayerPeriodic(enabled: boolean): void {
  connection?.setPeriodic(enabled);
}

/** Forward a browser position on the background connection (player.md, section 3.1). */
export function sendBrowserPlayback(playback: BrowserPlayback): void {
  connection?.sendBrowserPlayback(playback);
}

async function onServiceMessage(message: ServiceMessage): Promise<void> {
  if ('attention' in message) await saveAttention(message.attention);
  else if ('prime_time' in message) await savePrimeTimeStatus(message.prime_time);
  else if ('need_cookies' in message)
    await sendSiteCookies(message.need_cookies).catch((error: unknown) =>
      console.error('cookies for Tidy Reel failed', error),
    );
  else if ('subscription_found' in message) await notifyFound(message.subscription_found);
  else if ('subscription_downloaded' in message) await notifyDownloaded(message.subscription_downloaded);
}

async function notifyFound(event: { subscription_id: number; title: string; count: number }): Promise<void> {
  await browser.notifications.create(
    `${SUBSCRIPTION_NOTIFICATION_PREFIX}found:${event.subscription_id}:${Date.now()}`,
    {
      type: 'basic',
      iconUrl: browser.runtime.getURL('/icon/128.png'),
      title: 'Подписки',
      message: `У канала «${event.title}» новых видео: ${event.count}`,
    },
  );
}

async function notifyDownloaded(event: {
  group_id: number;
  title: string;
  count: number;
  job_id: number | null;
}): Promise<void> {
  await browser.notifications.create(`${DOWNLOADED_PREFIX}${event.job_id ?? ''}`, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    title: 'Скачано',
    message: `${event.title}: скачано видео — ${event.count}`,
    buttons: event.job_id === null ? [] : [{ title: 'Показать в папке' }],
  });
}

/** "Show in folder" in the notification about a downloaded subscription group. */
export async function onSubscriptionButton(id: string): Promise<void> {
  await browser.notifications.clear(id);
  const jobId = Number(id.slice(DOWNLOADED_PREFIX.length));
  if (!id.startsWith(DOWNLOADED_PREFIX) || !jobId) return;
  await downloadAction(jobId, 'show').catch((error: unknown) => console.error('show in folder failed', error));
}
