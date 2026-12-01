import { useEffect, useState, useSyncExternalStore } from 'react';
import { browser } from '@/shared/browser';
import { CARD_SIZE_DEFAULT } from './list';

/**
 * Settings (docs/extension/specification.md, section 1.2): shared between computers in `storage.sync`,
 * this computer only in `storage.local`. All parts of the extension see changes at once.
 */
export interface SyncSettings {
  /** After how many days of Chrome running without visiting its tabs a window or group is closed. 0 means never. */
  autoCloseDays: number;
  /** "Do not close": windows by permanent id. */
  keepWindowUids: string[];
  /** Window names by permanent id. */
  windowNames: Record<string, string>;
  syncServerUrl: string;
  /** The view of the lists of videos: rows or a grid of cards (docs/extension/specification.md, section 2). */
  listView: ListView;
  /** The width of a card of the grid, px: from CARD_SIZE_MIN to CARD_SIZE_MAX. */
  cardSize: number;
  /** Lists scroll on instead of going by pages ("Листать прокруткой"). */
  listScroll: boolean;
  /** «Скрывать превью»: a gray placeholder instead of every preview of a video (docs/extension/pages/videos.md, section 1). */
  hideThumbnails: boolean;
}

export type ListView = 'rows' | 'grid';

export interface LocalSettings {
  profileName: string;
  /** Random profile id for the local service; created on the first connection. */
  profileId: string;
  /** Port of the local Tidy Reel service on 127.0.0.1. */
  localServicePort: number;
  /** Access key to the local service; empty means the profile is not connected. */
  localServiceKey: string;
  /** What the extension puts into sites on this computer (docs/extension/pages/settings.md, section 6). */
  sitesSavedBanner: boolean;
  sitesDownloadBanner: boolean;
  downloadBannerSites: string[];
  sitesWatchTracking: boolean;
}

export interface Settings extends SyncSettings, LocalSettings {}

const SYNC_DEFAULTS: SyncSettings = {
  autoCloseDays: 30,
  keepWindowUids: [],
  windowNames: {},
  syncServerUrl: '',
  listView: 'rows',
  cardSize: CARD_SIZE_DEFAULT,
  listScroll: false,
  hideThumbnails: false,
};
const LOCAL_DEFAULTS: LocalSettings = {
  profileName: '',
  profileId: '',
  localServicePort: 47810,
  localServiceKey: '',
  sitesSavedBanner: true,
  sitesDownloadBanner: true,
  downloadBannerSites: [],
  sitesWatchTracking: true,
};
const SYNC_KEY = 'settings';
const LOCAL_KEY = 'localSettings';

export async function updateSettings(change: Partial<Settings>): Promise<void> {
  const current = await getSettings();
  const next = { ...current, ...change };
  const sync: SyncSettings = {
    autoCloseDays: next.autoCloseDays,
    keepWindowUids: next.keepWindowUids,
    windowNames: next.windowNames,
    syncServerUrl: next.syncServerUrl,
    listView: next.listView,
    cardSize: next.cardSize,
    listScroll: next.listScroll,
    hideThumbnails: next.hideThumbnails,
  };
  const local: LocalSettings = {
    profileName: next.profileName,
    profileId: next.profileId,
    localServicePort: next.localServicePort,
    localServiceKey: next.localServiceKey,
    sitesSavedBanner: next.sitesSavedBanner,
    sitesDownloadBanner: next.sitesDownloadBanner,
    downloadBannerSites: next.downloadBannerSites,
    sitesWatchTracking: next.sitesWatchTracking,
  };
  await Promise.all([
    browser.storage.sync.set({ [SYNC_KEY]: sync }),
    browser.storage.local.set({ [LOCAL_KEY]: local }),
  ]);
}

export async function getSettings(): Promise<Settings> {
  const [sync, local] = await Promise.all([browser.storage.sync.get(SYNC_KEY), browser.storage.local.get(LOCAL_KEY)]);
  return {
    ...SYNC_DEFAULTS,
    ...(sync[SYNC_KEY] as Partial<SyncSettings>),
    ...LOCAL_DEFAULTS,
    ...(local[LOCAL_KEY] as Partial<LocalSettings>),
  };
}

/** Settings for pages; updated when any part of the extension changes them. */
export function useSettings(): Settings | undefined {
  const [settings, setSettings] = useState<Settings>();
  useEffect(() => {
    const load = () => void getSettings().then(setSettings);
    load();
    browser.storage.onChanged.addListener(load);
    return () => browser.storage.onChanged.removeListener(load);
  }, []);
  return settings;
}

/**
 * Whether previews are hidden, for every preview on a page: one subscription to the storage for all of them, so a long
 * list does not read the settings once per row.
 */
export function useThumbnailsHidden(): boolean {
  return useSyncExternalStore(subscribeThumbnailsHidden, () => thumbnailsHidden !== false);
}

// Unknown until the settings are read: previews wait hidden, so a hidden one is never requested.
let thumbnailsHidden: boolean | undefined;
const thumbnailsHiddenListeners = new Set<() => void>();

function subscribeThumbnailsHidden(onChange: () => void): () => void {
  if (thumbnailsHiddenListeners.size === 0) {
    browser.storage.onChanged.addListener(loadThumbnailsHidden);
    loadThumbnailsHidden();
  }
  thumbnailsHiddenListeners.add(onChange);
  return () => {
    thumbnailsHiddenListeners.delete(onChange);
    if (thumbnailsHiddenListeners.size === 0) browser.storage.onChanged.removeListener(loadThumbnailsHidden);
  };
}

function loadThumbnailsHidden(): void {
  void getSettings().then(({ hideThumbnails }) => {
    if (hideThumbnails === thumbnailsHidden) return;
    thumbnailsHidden = hideThumbnails;
    for (const listener of thumbnailsHiddenListeners) listener();
  });
}

export type SiteSetting = 'sitesSavedBanner' | 'sitesDownloadBanner' | 'sitesWatchTracking';

/**
 * For scripts on sites: `onOff` runs once, when the setting is switched off on this computer. What is already
 * injected cannot be unloaded, so it removes itself (docs/extension/pages/site_page.md, section 0). Returns the unsubscribe.
 */
export function whenSiteSettingOff(setting: SiteSetting, onOff: () => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'local' || !(LOCAL_KEY in changes)) return;
    const next = changes[LOCAL_KEY]?.newValue as Partial<LocalSettings> | undefined;
    if (next?.[setting] !== false) return;
    browser.storage.onChanged.removeListener(listener);
    onOff();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
