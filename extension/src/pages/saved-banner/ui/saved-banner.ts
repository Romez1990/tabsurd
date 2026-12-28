import type { SavedMatch } from '@/entities/saved';
import { groupColor } from '@/shared/group-colors';
import { savedItemPageUrl } from '@/shared/saved-item-link';
import type { BannerFrameMessage } from '@/shared/site-banner-messages';
import { openNextTab } from '@/shared/tab-opening';
import { bindButton } from '@/shared/ui/banner-button';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  return Object.assign(document.createElement(tag), { textContent: text, className });
}

const dateTime = new Intl.DateTimeFormat('ru', { dateStyle: 'short', timeStyle: 'short' });

/** Shows the saved occurrences of a site address (docs/extension/pages/site_page.md, section 1). */
export function mountSavedBannerPage(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const matches = readMatches(params.get('matches'));
  const dismiss = () => post({ tabsurd: 'banner-close' });
  if (!matches.length) {
    dismiss();
    return;
  }
  const header = element('header');
  const close = element('button', '×', 'close');
  close.ariaLabel = 'Закрыть';
  close.onclick = dismiss;
  header.append(element('strong', 'Уже сохранено'), close);

  const list = element('ul');
  for (const match of matches) {
    const row = element('li');
    const link = element('button', match.title || 'Без названия', 'saved-link');
    bindButton(link, () =>
      openNextTab({ url: savedItemPageUrl(match.id, params.get('url') ?? '') }).catch(console.error),
    );

    const details = element(
      'span',
      `${match.kind === 'window' ? 'окно' : 'группа'} · ${match.tabs} · ${dateTime.format(match.savedAt)}`,
    );
    if (match.color) {
      const color = element('span', '', 'group-color');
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
  const { id, title, kind, tabs, savedAt } = value as Partial<SavedMatch>;
  return (
    typeof id === 'string' &&
    typeof title === 'string' &&
    (kind === 'window' || kind === 'group') &&
    Number.isFinite(tabs) &&
    Number.isFinite(savedAt)
  );
}

function post(message: BannerFrameMessage): void {
  parent.postMessage(message, '*');
}
