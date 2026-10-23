import { savedItemPageUrl } from '@/entities/saved';
import { localServiceClient, ServiceUnreachableError } from '@/shared/api';
import { browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import type { Found } from './collect';

/** `shortcut` (with "show"): the path of one of the video's shortcuts to select instead of the video. */
export async function archiveAction(
  fileId: number,
  action: 'open' | 'show',
  shortcut?: string,
): Promise<string | undefined> {
  const { localServicePort, localServiceKey } = await getSettings();
  const client = localServiceClient(localServicePort, localServiceKey);
  const path = action === 'open' ? '/api/files/{file_id}/open' : '/api/files/{file_id}/show';
  try {
    const { response, error } = await client.POST(path, {
      params: { path: { file_id: fileId }, ...(shortcut === undefined ? {} : { query: { shortcut } }) },
    });
    if (response.ok) return undefined;
    return response.status === 404
      ? 'Файл переместили, нужна индексация'
      : `Ошибка ${response.status}: ${JSON.stringify(error)}`;
  } catch (error) {
    if (!(error instanceof ServiceUnreachableError)) throw error;
    return error.message;
  }
}

/** What a click or Enter does on a result: plays the archive video, or goes to the tab, the saved page or the address. */
export async function openFound(found: Found, background: boolean, onMessage: (text: string) => void): Promise<void> {
  if (found.source === 'archive') {
    const message = await archiveAction(found.fileId, 'open');
    if (message) onMessage(message);
    return;
  }
  await goTo(found, background);
}

/** The click on a result that is not a video of the archive: the tab, the saved page or the address. */
export async function goTo(found: Found, background: boolean): Promise<void> {
  switch (found.source) {
    case 'open':
      await browser.tabs.update(found.tabId, { active: true });
      await browser.windows.update(found.windowId, { focused: true });
      return;
    case 'saved':
      await browser.tabs.create({ url: savedItemPageUrl(found.savedId, found.url), active: !background });
      return;
    case 'closed':
    case 'snapshot':
      await browser.tabs.create({ url: found.url, active: !background });
      return;
    case 'archive':
      return;
  }
}
