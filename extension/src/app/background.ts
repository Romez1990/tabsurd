import { getSaved } from '@/entities/saved';
import { AUTO_CLOSE_NOTIFICATION_PREFIX, runAutoClose } from '@/features/auto-close';
import { onCheckMessage, resumeBackgroundCheck } from '@/features/background-check';
import {
  onBannerTabActivated,
  onBannerWindowFocused,
  onDownloadFormMessage,
  openDownloadForm,
  scheduleBannerRefresh,
  showDownloadBanner,
} from '@/features/download-banner';
import { restoreTabs, restoreWindows, returnSaved } from '@/features/restore-windows';
import { saveAndCloseGroup, saveAndCloseWindow } from '@/features/save-close';
import { showBannerIfSaved } from '@/features/saved-banner';
import { onSubscriptionButton, SUBSCRIPTION_NOTIFICATION_PREFIX, startServiceEvents } from '@/features/service-events';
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
import { type Browser, browser } from '@/shared/browser';

/** Background script handlers. Registered synchronously on every wake-up, otherwise Chrome does not call them. */
export function startBackground(): void {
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
    // Right when loading starts; once more when it completes, in case the tab still held the old document at the start.
    if (info.status === 'loading' || info.url) void showBannerIfSaved(id, tab.url, 'start');
    if (info.status === 'complete') void showBannerIfSaved(id, tab.url, 'complete');
    if (info.status === 'complete' || info.url) void showDownloadBanner(id, tab.url);
  });
  browser.tabs.onActivated.addListener((info) => void onBannerTabActivated(info));
  browser.windows.onFocusChanged.addListener((windowId) => void onBannerWindowFocused(windowId));
  browser.tabs.onRemoved.addListener((id, info) => void onTabRemoved(id, info));
  browser.windows.onCreated.addListener(changed);
  browser.windows.onRemoved.addListener(changed);
  browser.windows.onBoundsChanged.addListener(changed);
  browser.tabGroups.onCreated.addListener(changed);
  browser.tabGroups.onUpdated.addListener(changed);
  browser.tabGroups.onMoved.addListener(changed);
  browser.tabGroups.onRemoved.addListener(changed);

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === HISTORY_ALARM) void onHistoryAlarm().then(autoClose);
    if (alarm.name === TRASH_ALARM) void cleanTrash().catch((e: unknown) => console.error(e));
  });
  browser.notifications.onButtonClicked.addListener((id) => {
    if (id === LOSS_NOTIFICATION) void restoreLastLoss();
    if (id.startsWith(AUTO_CLOSE_NOTIFICATION_PREFIX)) void returnAutoClosed(id);
    if (id.startsWith(SUBSCRIPTION_NOTIFICATION_PREFIX)) void onSubscriptionButton(id);
  });
  browser.notifications.onClicked.addListener((id) => {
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
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) =>
    onDownloadFormMessage(message, sendResponse),
  );
  browser.commands.onCommand.addListener((command) => {
    if (command === DOWNLOAD_FORM_COMMAND) void openFormOfActiveTab();
  });

  void ensureHistoryAlarm();
  void ensureTrashAlarm();
  startServiceEvents(scheduleBannerRefresh);
  void resumeBackgroundCheck();
  void startTracking();
}

const DOWNLOAD_FORM_COMMAND = 'download-form';

/** Alt+Shift+D: the "Download" form for the current page (docs/extension/hotkeys.md). */
async function openFormOfActiveTab(): Promise<void> {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.url && /^https?:/i.test(tab.url)) await openDownloadForm(tab.url);
}

/** After installation the "First run" page opens (docs/extension/pages/onboarding.md). */
async function onExtensionInstalled(details: Browser.runtime.InstalledDetails): Promise<void> {
  if (details.reason !== 'install') return;
  await browser.tabs.create({ url: browser.runtime.getURL('/onboarding.html') });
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
  await browser.tabs.create({ url: `${browser.runtime.getURL('/app.html')}#${section}` });
}
