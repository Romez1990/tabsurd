import { type Browser, browser } from 'wxt/browser';
import {
  type BannerAction,
  type BannerMatch,
  DOWNLOAD_BANNER_MATCHES,
  runBannerAction,
} from '@/shared/download-banner-actions';
import { type PageCheck, readPageCheck, requestPageCheck, watchPageCheck } from '@/shared/page-check';
import {
  type BannerState,
  requestVisiblePageStatus,
  videoJobLink,
  videoStatusLabel,
  watchVisiblePageStatus,
} from '@/shared/page-status';
import { type AttentionSnapshot, watchAttention } from '@/shared/queue-attention-state';
import { SERVER_CASE_TEXT, type ServerCase, watchServerCases } from '@/shared/server-state';
import { type DownloadFrameMessage, OPEN_FORM_MESSAGE } from '@/shared/site-banner-messages';
import { openNextTab } from '@/shared/tab-opening';
import { bindButton } from '@/shared/ui/banner-button';
import { formatInterest, openedText, profileText, vlcText } from '@/shared/watch-format';
import { renderChannelButtons } from './channel-buttons';

type Check = Extract<NonNullable<PageCheck['data']>, { video: unknown }>;
type Match = BannerMatch & { url: string };
type FormMode = 'download' | 'subscribe' | 'edit';

/** Mount the download and channel controls in an extension iframe (site_page.md, sections 2–4). */
export function mountDownloadBannerPage(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const url = params.get('url') ?? '';
  const tabId = Number(params.get('tabId'));
  const kind = params.get('kind') === 'channel' ? 'channel' : 'video';
  const actions = document.createElement('section');
  actions.className = 'actions';
  const attention = document.createElement('section');
  const hint = document.createElement('p');
  hint.className = 'status error';
  hint.setAttribute('role', 'status');
  const matches = document.createElement('section');
  const watch = document.createElement('section');
  const close = button('×', () => post({ tabsurd: 'download-banner-close' }));
  close.className = 'close';
  close.setAttribute('aria-label', 'Закрыть');
  root.append(close, attention, hint, matches, watch, actions);

  let state: BannerState | undefined;
  let check: Check | undefined;
  let checkError = '';
  let hintText = '';
  let queue: AttentionSnapshot | null = null;
  let servers: ServerCase[] = [];
  let found: Match[] = [];
  let matchesPort: Browser.runtime.Port | undefined;
  let matchUrls = '';
  let retryMatches: ReturnType<typeof setTimeout> | undefined;
  let pending = false;
  const previous = new Map<HTMLElement, string>();
  const showError = (error: unknown) => {
    console.error(error);
    hintText = error instanceof Error ? error.message : 'Действие прервано';
    schedule();
  };
  const action = (request: BannerAction, refresh = false) => {
    return runBannerAction(request)
      .then(() => (refresh ? requestVisiblePageStatus(url) : undefined))
      .catch(showError);
  };
  const openForm = (mode: FormMode) => {
    return browser.runtime
      .sendMessage({ type: OPEN_FORM_MESSAGE, url, kind, mode })
      .then((opened) => {
        hintText = opened ? '' : 'Не открылось: нажмите Alt+Shift+D';
        schedule();
      })
      .catch(showError);
  };
  const update = (node: HTMLElement, value: unknown, render: () => (HTMLElement | string)[]) => {
    const key = JSON.stringify(value);
    if (previous.get(node) === key) return;
    previous.set(node, key);
    node.replaceChildren(...render());
  };
  const render = () => {
    if (document.visibilityState !== 'visible') return;
    syncMatches();
    if (hint.textContent !== hintText) hint.textContent = hintText;
    update(
      actions,
      [
        state?.status,
        state?.error,
        state?.channelHasAll,
        state?.subscriptionId,
        state?.channelFolders,
        check,
        checkError,
      ],
      renderActions,
    );
    update(attention, [queue, servers], renderAttention);
    update(matches, found, () =>
      found.map((match) =>
        button(match.label, () => action({ kind: 'open-match', key: match.key, url: match.url, tabId })),
      ),
    );
    update(watch, [state?.watch, state?.watchError, state?.fileId], renderWatch);
  };
  const schedule = () => {
    if (pending || document.visibilityState !== 'visible') return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      render();
    });
  };
  const stopMatches = () => {
    clearTimeout(retryMatches);
    const port = matchesPort;
    matchesPort = undefined;
    matchUrls = '';
    port?.disconnect();
  };
  function syncMatches() {
    const urls = [...new Set([url, check?.video.channel_url].filter((value): value is string => Boolean(value)))];
    const current = JSON.stringify(urls);
    if (current === matchUrls) return;
    stopMatches();
    matchUrls = current;
    const port = browser.runtime.connect({ name: DOWNLOAD_BANNER_MATCHES });
    matchesPort = port;
    port.onMessage.addListener((items: Match[]) => {
      found = items;
      schedule();
    });
    port.onDisconnect.addListener(() => {
      if (matchesPort !== port) return;
      matchesPort = undefined;
      matchUrls = '';
      retryMatches = setTimeout(schedule, 2000);
    });
    port.postMessage({ urls, tabId });
  }
  function renderActions(): (HTMLElement | string)[] {
    if (kind === 'channel') {
      if (state?.kind !== 'channel') return [];
      const group = renderChannelButtons(state.subscriptionId !== null, state.channelHasAll === true, openForm);
      return [...(state.channelFolders ?? []).map((folder) => folderButton(url, folder)), group];
    }
    const items: HTMLElement[] = [];
    const error = checkError || state?.error;
    if (error) {
      const message = document.createElement('span');
      message.className = 'status error';
      message.textContent = error;
      items.push(
        message,
        button('Повторить', () => {
          return Promise.all([
            checkError && requestPageCheck(tabId, url, true).catch(showError),
            state?.error && requestVisiblePageStatus(url).catch(showError),
          ]);
        }),
      );
    }
    const status = state?.status;
    if (!status || (!check && !videoStatusLabel(status))) {
      if (error) return items;
      const progress = document.createElement('div');
      progress.className = 'loading';
      progress.setAttribute('role', 'progressbar');
      progress.setAttribute('aria-label', 'Загружаем данные видео');
      return [progress];
    }
    const label = videoStatusLabel(status);
    if (status.downloaded) {
      items.push(folderIconButton(() => action({ kind: 'show-file', url })));
    } else if (check) {
      const channelUrl = check.video.channel_url;
      if (channelUrl) items.push(...check.channel_folders.map((folder) => folderButton(channelUrl, folder)));
    }
    if (label) {
      const caption = status.paused ? `${label} · На паузе` : label;
      const link = videoJobLink(status);
      const text = link
        ? button(caption, () => {
            return openNextTab({ url: browser.runtime.getURL('/app.html') + link }).catch(showError);
          })
        : document.createElement('span');
      text.textContent = caption;
      text.title = status.queued ?? status.downloaded ?? '';
      if (status.paused || label === 'Ожидается удаление оригинала') text.className = 'status warning';
      else if (label === 'В очереди' || label === 'В очереди сжатия') text.className = 'status queued';
      else if (label === 'Уже скачано' || label === 'Перезалив') text.className = 'status success';
      if (link) text.classList.add('job-link');
      items.push(text);
    } else {
      const download = button('Скачать', () => openForm('download'));
      download.className = 'primary video-download';
      items.push(download);
    }
    return items;
  }
  function folderButton(address: string, folder: string): HTMLButtonElement {
    return folderIconButton(() => action({ kind: 'show-folder', url: address, folder }), folder);
  }
  function renderAttention(): HTMLElement[] {
    const cases = queue?.cases ?? [];
    if (!cases.length && !servers.length) return [];
    const title = document.createElement('strong');
    title.textContent = 'Нужно ваше решение';
    const rows: HTMLElement[] = cases.map((item) => {
      const row = document.createElement('div');
      const section = item.queue === 'recompress' ? 'recompress' : 'downloads';
      row.append(
        item.text,
        button('Открыть очередь', () => {
          return openNextTab({ url: `${browser.runtime.getURL('/app.html')}#${section}` }).catch(showError);
        }),
      );
      return row;
    });
    for (const item of servers) {
      const row = document.createElement('div');
      row.textContent = SERVER_CASE_TEXT[item.server];
      if (!item.muted) row.append(button('Заглушить', () => action({ kind: 'mute-server', server: item.server })));
      rows.push(row);
    }
    const loud = cases.some((item) => !item.muted);
    if (loud || servers.some((item) => !item.muted)) {
      rows.push(
        button('Заглушить', () => {
          return Promise.all([
            loud && action({ kind: 'mute-queue' }),
            ...servers
              .filter((item) => !item.muted)
              .map((item) => action({ kind: 'mute-server', server: item.server })),
          ]);
        }),
      );
    }
    return [title, ...rows];
  }
  function renderWatch(): HTMLElement[] {
    const info = state?.watch;

    const infoLine = document.createElement('div');
    if (info) infoLine.textContent = watchText(info, state?.fileId != null);
    const items = [infoLine];
    const fileId = state?.fileId;
    if (fileId != null) infoLine.append(button('Play', () => action({ kind: 'play', id: fileId }, true)));
    if (state?.watchError)
      infoLine.append(
        state.watchError,
        button('Повторить', () => requestVisiblePageStatus(url).catch(showError)),
      );
    if (!info) return infoLine.hasChildNodes() ? items : [];
    if (info.video_id !== null) {
      const id = info.video_id;
      items.push(
        sympathy('Симпатия к видео', info.sympathy, (value) => action({ kind: 'like-video', id, value }, true)),
      );
    }
    if (info.channel_id !== null) {
      const id = info.channel_id;
      items.push(
        sympathy('Симпатия к каналу', info.channel_sympathy, (value) =>
          action({ kind: 'like-channel', id, value }, true),
        ),
      );
    }
    return items;
  }
  const cleanups = [
    watchVisiblePageStatus(url, kind, (value) => {
      state = value;
      schedule();
    }),
    watchAttention((value) => {
      queue = value;
      schedule();
    }),
    watchServerCases((value) => {
      servers = value;
      schedule();
    }),
  ];
  if (tabId && kind === 'video') {
    const showCheck = (entry: PageCheck | undefined) => {
      if (entry?.data && 'video' in entry.data) check = entry.data;
      checkError = entry?.pending ? '' : (entry?.error ?? '');
      schedule();
    };
    void readPageCheck(tabId, url).then(showCheck).catch(showError);
    cleanups.push(watchPageCheck(tabId, url, showCheck));
  }
  const visibility = () => {
    if (document.visibilityState === 'visible') schedule();
    else stopMatches();
  };
  document.addEventListener('visibilitychange', visibility);
  const observer = new ResizeObserver(() =>
    post({ tabsurd: 'download-banner-height', height: Math.ceil(root.getBoundingClientRect().height) }),
  );
  observer.observe(root);
  window.addEventListener(
    'pagehide',
    () => {
      for (const cleanup of cleanups) cleanup();
      stopMatches();
      document.removeEventListener('visibilitychange', visibility);
      observer.disconnect();
    },
    { once: true },
  );
  schedule();
}

function watchText(info: NonNullable<BannerState['watch']>, hasFile: boolean): string {
  const facts = [
    openedText(info.opens, info.played_seconds),
    info.interest === null ? null : `интерес ${formatInterest(info.interest)}`,
    profileText(info.profile),
    hasFile ? vlcText(info.vlc_opens, info.vlc_played_seconds) : null,
  ];
  return facts.filter(Boolean).join(' · ');
}

function sympathy(label: string, value: number | null, onChange: (value: number) => void): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'sympathy';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '10';
  slider.step = '0.1';
  slider.value = String(value ?? 5);
  slider.hidden = value === null;
  slider.setAttribute('aria-label', label);
  const shown = document.createElement('output');
  shown.hidden = slider.hidden;
  const update = () => {
    shown.value = slider.valueAsNumber.toLocaleString('ru');
  };
  slider.oninput = update;
  slider.onchange = () => onChange(slider.valueAsNumber);
  update();
  row.append(
    button(label, () => {
      slider.hidden = false;
      shown.hidden = false;
      slider.focus();
    }),
    slider,
    shown,
  );
  return row;
}

function button(label: string, run: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  bindButton(node, run);
  return node;
}

function folderIconButton(run: () => void, title = 'Показать в папке'): HTMLButtonElement {
  const item = button('', run);
  item.className = 'folder-button';
  item.setAttribute('aria-label', 'Показать в папке');
  item.title = title;
  const icon = document.createElement('span');
  icon.className = 'folder-icon';
  icon.setAttribute('aria-hidden', 'true');
  item.append(icon);
  return item;
}

function post(message: DownloadFrameMessage): void {
  parent.postMessage(message, '*');
}
