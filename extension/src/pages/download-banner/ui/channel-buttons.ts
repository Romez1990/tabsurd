import { bindButton } from '@/shared/ui/banner-button';

type Mode = 'download' | 'subscribe' | 'edit';

/** The state and action of each side of the channel button group. */
export function channelActions(
  subscribed: boolean,
  hasAll: boolean,
): { label: string; success: boolean; mode: Mode }[] {
  const downloaded = subscribed || hasAll;
  return [
    { label: downloaded ? 'Скачать ещё' : 'Скачать', success: downloaded, mode: 'download' },
    { label: subscribed ? 'Подписан' : 'Подписаться', success: subscribed, mode: subscribed ? 'edit' : 'subscribe' },
  ];
}
/** The two joined actions for every channel state (site_page.md, section 3). */
export function renderChannelButtons(
  subscribed: boolean,
  hasAll: boolean,
  openForm: (mode: Mode) => void,
): HTMLElement {
  const group = document.createElement('div');
  group.className = 'button-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Действия с каналом');
  group.append(
    ...channelActions(subscribed, hasAll).map(({ label, success, mode }) =>
      channelButton(label, success, () => openForm(mode)),
    ),
  );
  return group;
}

/** Keep the button labels, actions, and success colors under one rule. */
function channelButton(label: string, success: boolean, open: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className = success ? 'primary success' : 'primary';
  bindButton(button, open);
  return button;
}
