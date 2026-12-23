import type { SavedMatch } from '@/entities/saved';
import { groupColor } from '@/shared/group-colors';
import { savedItemPageUrl } from '@/shared/saved-item-link';
import type { BannerFrameMessage } from '@/shared/site-banner-messages';
import { openNextTab } from '@/shared/tab-opening';

const dateTime = new Intl.DateTimeFormat('ru', { dateStyle: 'short', timeStyle: 'short' });

/** Shows the saved occurrences of a site address (docs/extension/pages/site_page.md, section 1). */
export function mountSavedBannerPage(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const matches = readMatches(params.get('matches'));
  if (!matches.length) {
    post({ tabsurd: 'banner-close' });
    return;
  }
  const header = document.createElement('header');
  const title = document.createElement('strong');
  title.textContent = 'Уже сохранено';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Закрыть');
  close.onclick = () => post({ tabsurd: 'banner-close' });
  header.append(title, close);

  const list = document.createElement('ul');
  for (const match of matches) {
    const row = document.createElement('li');
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'saved-link';
    link.textContent = match.title || 'Без названия';
    link.onclick = () => {
      void openNextTab({ url: savedItemPageUrl(match.id, params.get('url') ?? '') }).catch(console.error);
    };

    const details = document.createElement('span');
    details.textContent = `${match.kind === 'window' ? 'окно' : 'группа'} · ${match.tabs} · ${dateTime.format(match.savedAt)}`;
    if (match.color) {
      const color = document.createElement('span');
      color.className = 'group-color';
      color.style.backgroundColor = groupColor(match.color);
      row.append(color);
    }
    row.append(link, details);
    list.append(row);
  }
  root.append(header, list);
  const observer = new ResizeObserver(() =>
    post({ tabsurd: 'banner-height', height: Math.ceil(root.getBoundingClientRect().height) }),
  );
  observer.observe(root);
  window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
}

function readMatches(value: string | null): SavedMatch[] {
  try {
    const data: unknown = JSON.parse(value ?? '[]');
    return Array.isArray(data) ? data.filter(isSavedMatch) : [];
  } catch {
    return [];
  }
}

function isSavedMatch(value: unknown): value is SavedMatch {
  if (!value || typeof value !== 'object') return false;
  const match = value as Partial<SavedMatch>;
  return (
    typeof match.id === 'string' &&
    typeof match.title === 'string' &&
    (match.kind === 'window' || match.kind === 'group') &&
    Number.isFinite(match.tabs) &&
    Number.isFinite(match.savedAt)
  );
}

function post(message: BannerFrameMessage): void {
  parent.postMessage(message, '*');
}
