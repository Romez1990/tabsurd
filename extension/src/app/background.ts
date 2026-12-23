import { startPageChecks } from '@/entities/download';
import { getSaved } from '@/entities/saved';
import { AUTO_CLOSE_NOTIFICATION_PREFIX, runAutoClose } from '@/features/auto-close';
import { onCheckMessage, resumeBackgroundCheck } from '@/features/background-check';
import {
  onDownloadFormMessage,
  onLocalServerStatus,
  onPageStatusSignal,
  onVisibleChannelSubscriptionsChanged,
  openDownloadForm,
  showDownloadBanner,
  startDownloadBannerActions,
  startVisiblePageStatuses,
} from '@/features/download-banner';
import { runGlobalCommand } from '@/features/global-hotkeys';
import { restoreTabs, restoreWindows, returnSaved } from '@/features/restore-windows';
import { saveAndCloseGroup, saveAndCloseWindow } from '@/features/save-close';
import { showBannerIfSaved } from '@/features/saved-banner';
import {
  onSubscriptionButton,
  SUBSCRIPTION_NOTIFICATION_PREFIX,
  startServiceEvents,
  subscribeToPageStatuses,
} from '@/features/service-events';
import {
  clearLastLoss,
  ensureHistoryAlarm,
  getLastLoss,
  HISTORY_ALARM,
  LOSS_NOTIFICATION,
  onHistoryAlarm,
  onTabRemoved,
  scheduleSnapshot,
  startTracking,
} from '@/features/track-windows';
import { cleanTrash, ensureTrashAlarm, TRASH_ALARM } from '@/features/trash-cleanup';
import { checkDigests, DIGEST_ALARM, ensureDigestAlarm, onDigestNotificationClick } from '@/features/watch-digest';
import { onWatchMessage, scheduleSend, syncWatchRegistration } from '@/features/watch-tracking';
import {
  onServerAlarm,
  onServerNotificationButton,
  onServerNotificationClick,
  SERVER_ALARM,
  startServerStatus,
} from '@/shared/api';
import { type Browser, browser } from '@/shared/browser';
import { PAGE_CHANGED_MESSAGE } from '@/shared/site-banner-messages';
import { LOCAL_SETTINGS_KEY } from '@/shared/site-settings';
import { openNextTab } from '@/shared/tab-opening';
import { onPlayerSnapshot, startSharedPlayer } from './background-player';
import { ensureWeeklyBackup, listenForBackupEvents, WEEKLY_BACKUP_ALARM } from './weekly-backup';

/** Background script handlers. Registered synchronously on every wake-up, otherwise Chrome does not call them. */
export function startBackground(): void {
  startPageChecks();
  browser.runtime.onInstalled.addListener(onExtensionInstalled);
  browser.runtime.onStartup.addListener(() => void cleanTrash().catch((e: unknown) => console.error(e)));

  const changed = () => scheduleSnapshot();
  browser.tabs.onCreated.addListener(changed);
  browser.tabs.onUpdated.addListener(changed);
  browser.tabs.onMoved.addListener(changed);
  browser.tabs.onAttached.addListener(changed);
  browser.tabs.onDetached.addListener(changed);
  browser.tabs.onActivated.addListener(changed);
  browser.tabs.onReplaced.addListener(changed);
  browser.tabs.onUpdated.addListener((id, info, tab) => {
    if (info.url) void browser.tabs.sendMessage(id, { type: PAGE_CHANGED_MESSAGE }).catch(() => undefined);
    if (info.status === 'complete' || info.url || info.status === 'loading') {
      void showSiteBanner(id, tab.url, info.status === 'complete' ? 'complete' : 'start').catch(console.error);
    }
  });
  browser.tabs.onActivated.addListener(({ tabId }) => void showSiteBanner(tabId).catch(console.error));
  browser.windows.onFocusChanged.addListener((windowId) => {
    if (windowId !== browser.windows.WINDOW_ID_NONE) void showWindowBanner(windowId).catch(console.error);
  });
  const minimizedWindows = new Set<number>();
  browser.windows.onBoundsChanged.addListener(({ id, state }) => {
    if (id === undefined) return;
    if (state === 'minimized') minimizedWindows.add(id);
    else if (minimizedWindows.delete(id)) void showWindowBanner(id).catch(console.error);
  });
  browser.windows.onRemoved.addListener((id) => minimizedWindows.delete(id));
  browser.tabs.onRemoved.addListener((id, info) => void onTabRemoved(id, info));
  browser.windows.onCreated.addListener(changed);
  browser.windows.onRemoved.addListener(changed);
  browser.windows.onBoundsChanged.addListener(changed);
  browser.tabGroups.onCreated.addListener(changed);
  browser.tabGroups.onUpdated.addListener(changed);
  browser.tabGroups.onMoved.addListener(changed);
  browser.tabGroups.onRemoved.addListener(changed);

  listenForBackupEvents();
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === HISTORY_ALARM) void onHistoryAlarm().then(autoClose);
    if (alarm.name === TRASH_ALARM) void cleanTrash().catch((e: unknown) => console.error(e));
    if (alarm.name === SERVER_ALARM) void onServerAlarm(alarm.name).catch((e: unknown) => console.error(e));
    if (alarm.name === DIGEST_ALARM) void checkDigests().catch((e: unknown) => console.error(e));
    if (alarm.name === WEEKLY_BACKUP_ALARM)
      void ensureWeeklyBackup().catch((e: unknown) => console.error('Could not create weekly Tabsurd backup', e));
  });
  browser.notifications.onButtonClicked.addListener((id) => {
    if (onServerNotificationButton(id)) return;
    if (id === LOSS_NOTIFICATION) void restoreLastLoss();
    if (id.startsWith(AUTO_CLOSE_NOTIFICATION_PREFIX)) void returnAutoClosed(id);
    if (id.startsWith(SUBSCRIPTION_NOTIFICATION_PREFIX)) void onSubscriptionButton(id);
  });
  browser.notifications.onClicked.addListener((id) => {
    if (onServerNotificationClick(id) || onDigestNotificationClick(id)) return;
    const section =
      id === LOSS_NOTIFICATION
        ? 'recovery'
        : id.startsWith(AUTO_CLOSE_NOTIFICATION_PREFIX)
          ? 'saved'
          : id.startsWith(SUBSCRIPTION_NOTIFICATION_PREFIX)
            ? 'downloads/subscriptions'
            : null;
    if (!section) return;
    void browser.notifications.clear(id);
    void openAppSection(section);
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => onCheckMessage(message, sendResponse));
  browser.runtime.onMessage.addListener((message, sender, sendResponse) =>
    onWatchMessage(message, sender, sendResponse),
  );
  // Watch tracking follows its setting, the connection and the site access (docs/extension/technologies.md, 2.7).
  const syncWatch = () => void syncWatchRegistration().catch((e: unknown) => console.error(e));
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    syncWatch();
    const settings = changes[LOCAL_SETTINGS_KEY];
    const previous = settings?.oldValue as { sitesDownloadBanner?: boolean } | undefined;
    const next = settings?.newValue as { sitesDownloadBanner?: boolean } | undefined;
    if (previous?.sitesDownloadBanner !== false && next?.sitesDownloadBanner === false) {
      void showSavedBanners().catch(console.error);
    }
  });
  browser.permissions.onAdded.addListener(syncWatch);
  browser.permissions.onRemoved.addListener(syncWatch);
  browser.runtime.onMessage.addListener((message, sender, sendResponse) =>
    onDownloadFormMessage(message, sendResponse, sender.tab),
  );
  startDownloadBannerActions();
  browser.commands.onCommand.addListener((command) => {
    void runGlobalCommand(command, {
      saveCloseWindow: (id) => saveAndCloseWindow(id, 'manual'),
      openDownloadForm: (url, tabId) => openDownloadForm(url, 'download', undefined, tabId),
    }).catch((e: unknown) => console.error(e));
  });

  void ensureHistoryAlarm();
  void ensureTrashAlarm();
  void ensureWeeklyBackup().catch((e: unknown) => console.error('Could not schedule weekly Tabsurd backup', e));
  // A digest that became ready while Chrome was closed is told now (docs/extension/pages/videos.md, section 1).
  void ensureDigestAlarm()
    .then(() => checkDigests())
    .catch((e: unknown) => console.error(e));
  // The servers' status tracker starts before the connection: the banner on sites follows its transitions
  // (docs/extension/technologies.md, section 2.6.1).
  startServerStatus((server, status) => {
    if (server === 'local') void onLocalServerStatus(status, showSiteBanner).catch((e: unknown) => console.error(e));
    // The observations that waited for Tidy Reel go now.
    if (server === 'local' && status === 'online') scheduleSend();
  });
  startVisiblePageStatuses(subscribeToPageStatuses);
  startSharedPlayer();
  startServiceEvents(onPageStatusSignal, onVisibleChannelSubscriptionsChanged, onPlayerSnapshot);
  void resumeBackgroundCheck();
  syncWatch();
  void startTracking();
}

async function showSiteBanner(tabId: number, url?: string, phase: 'start' | 'complete' = 'start'): Promise<void> {
  const savedUrl = await showDownloadBanner(tabId, url, phase);
  if (savedUrl) await showBannerIfSaved(tabId, savedUrl);
}

async function showSavedBanners(): Promise<void> {
  for (const tab of await browser.tabs.query({ active: true })) {
    if (tab.id !== undefined) await showSiteBanner(tab.id, tab.url);
  }
}

async function showWindowBanner(windowId: number): Promise<void> {
  const [tab] = await browser.tabs.query({ active: true, windowId });
  if (tab?.id !== undefined) await showSiteBanner(tab.id, tab.url);
}

/** After installation the "First run" page opens (docs/extension/pages/onboarding.md). */
async function onExtensionInstalled(details: Browser.runtime.InstalledDetails): Promise<void> {
  if (details.reason !== 'install') return;
  await openNextTab({ url: browser.runtime.getURL('/onboarding.html') });
}

/** Auto-close (docs/extension/specification.md, section 3.2), together with snapshot history, every 10 minutes. */
function autoClose(): Promise<void> {
  return runAutoClose({
    window: (id) => saveAndCloseWindow(id, 'auto'),
    group: (id) => saveAndCloseGroup(id, 'auto'),
  });
}

async function restoreLastLoss(): Promise<void> {
  await browser.notifications.clear(LOSS_NOTIFICATION);
  const loss = await getLastLoss();
  if (!loss) return;
  await clearLastLoss();
  await restoreWindows(loss.windows);
  for (const { window, tabs } of loss.tabs) await restoreTabs(window, tabs);
}

async function returnAutoClosed(notificationId: string): Promise<void> {
  await browser.notifications.clear(notificationId);
  const item = await getSaved(notificationId.slice(AUTO_CLOSE_NOTIFICATION_PREFIX.length));
  if (item) await returnSaved(item);
}

async function openAppSection(section: string): Promise<void> {
  await openNextTab({ url: `${browser.runtime.getURL('/app.html')}#${section}` });
}
