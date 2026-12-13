import { browser } from '@/shared/browser';

/** Keys of the browser that work on any tab (docs/extension/hotkeys.md, section 1); they are declared in `wxt.config.ts`. */
export const COMMAND_SAVE_CLOSE = 'save-close';
export const COMMAND_DOWNLOAD_FORM = 'download-form';

/** What the commands do; passed in, because a feature does not use another feature. */
export interface CommandActions {
  saveCloseWindow: (windowId: number) => Promise<unknown>;
  openDownloadForm: (url: string, tabId: number | undefined) => Promise<unknown>;
}

/** Alt+Shift+S saves and closes the current window; Alt+Shift+D opens the "Download" form for the current page. */
export async function runGlobalCommand(command: string, actions: CommandActions): Promise<void> {
  if (command === COMMAND_SAVE_CLOSE) {
    const window = await browser.windows.getLastFocused({ windowTypes: ['normal'] });
    if (window.id !== undefined) await actions.saveCloseWindow(window.id);
  }
  if (command === COMMAND_DOWNLOAD_FORM) {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab?.url && /^https?:/i.test(tab.url)) await actions.openDownloadForm(tab.url, tab.id);
  }
}

/** The keys the user has now, by command name; a command without a key is not in the result (section 3). */
export async function getCommandKeys(): Promise<Record<string, string>> {
  const commands = await browser.commands.getAll();
  return Object.fromEntries(commands.flatMap((c) => (c.name && c.shortcut ? [[c.name, c.shortcut]] : [])));
}
