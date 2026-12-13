import { beforeEach, describe, expect, it, vi } from 'vitest';

const browser = {
  windows: { getLastFocused: vi.fn() },
  tabs: { query: vi.fn() },
  commands: { getAll: vi.fn() },
};
vi.mock('@/shared/browser', () => ({ browser }));

const actions = { saveCloseWindow: vi.fn(async () => undefined), openDownloadForm: vi.fn(async () => undefined) };

describe('runGlobalCommand', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves and closes the last focused window', async () => {
    browser.windows.getLastFocused.mockResolvedValue({ id: 7 });
    const { runGlobalCommand } = await import('./commands');
    await runGlobalCommand('save-close', actions);
    expect(actions.saveCloseWindow).toHaveBeenCalledWith(7);
  });

  it('opens the form for a web page but not for a browser page', async () => {
    const { runGlobalCommand } = await import('./commands');
    browser.tabs.query.mockResolvedValue([{ id: 17, url: 'https://example.com/v' }]);
    await runGlobalCommand('download-form', actions);
    expect(actions.openDownloadForm).toHaveBeenCalledWith('https://example.com/v', 17);
    browser.tabs.query.mockResolvedValue([{ url: 'chrome://extensions' }]);
    await runGlobalCommand('download-form', actions);
    expect(actions.openDownloadForm).toHaveBeenCalledTimes(1);
  });
});

describe('getCommandKeys', () => {
  it('leaves out a command without a key', async () => {
    browser.commands.getAll.mockResolvedValue([
      { name: 'save-close', shortcut: 'Alt+Shift+S' },
      { name: 'download-form', shortcut: '' },
    ]);
    const { getCommandKeys } = await import('./commands');
    expect(await getCommandKeys()).toEqual({ 'save-close': 'Alt+Shift+S' });
  });
});
