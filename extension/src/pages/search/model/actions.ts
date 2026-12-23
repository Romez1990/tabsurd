import { savedItemPageUrl } from '@/entities/saved';
import { playFile } from '@/entities/watch';
import { localServiceClient, ServerUnreachableError } from '@/shared/api';
import { browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { errorText } from '@/shared/lib';
import { openNextTab } from '@/shared/tab-opening';
import type { Found } from './collect';

/** Shows the archive video in Explorer; `shortcut`: the path of one of its shortcuts to select instead. */
export async function showArchive(fileId: number, shortcut?: string): Promise<string | undefined> {
  const { localServicePort, localServiceKey } = await getSettings();
  const client = localServiceClient(localServicePort, localServiceKey);
  try {
    const { response, error } = await client.POST('/api/files/{file_id}/show', {
      params: { path: { file_id: fileId }, ...(shortcut === undefined ? {} : { query: { shortcut } }) },
    });
    if (response.ok) return undefined;
    return response.status === 404 ? 'Файл не найден' : `Ошибка ${response.status}: ${JSON.stringify(error)}`;
  } catch (error) {
    if (!(error instanceof ServerUnreachableError)) throw error;
    return error.message;
  }
}

/** What a click or Enter does on a result: plays the archive video, or goes to the tab, the saved page or the address. */
export async function openFound(found: Found, background: boolean, onMessage: (text: string) => void): Promise<void> {
  if (found.source === 'archive') {
    // Any archive video plays with the play queue of this search, a never watched one too (search.md, section 3).
    await playFile(found.fileId, null, found.queue).catch((e: unknown) => onMessage(errorText(e)));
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
      await openNextTab({ url: savedItemPageUrl(found.savedId, found.url), active: !background });
      return;
    case 'closed':
    case 'snapshot':
      await openNextTab({ url: found.url, active: !background });
      return;
    case 'archive':
      return;
  }
}
