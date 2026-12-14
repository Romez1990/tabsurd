import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFullBackupFile } from './transfer';

const mocks = vi.hoisted(() => ({
  saved: [{ id: 'saved-one' }, { id: 'saved-two' }],
  exportSaved: vi.fn(),
  syncSettings: { localServicePort: 47810 },
  localSettings: { theme: 'dark', searchHistory: ['private'], digestTold: ['private'] },
  snapshots: [{ takenAt: 1, windows: [] }],
  closedTabs: [{ url: 'https://example.com', title: 'Example', closedAt: 2 }],
  searchHistory: [{ query: 'music', usedAt: 3, count: 1 }],
}));

vi.mock('@/entities/saved', () => ({
  listSaved: async () => mocks.saved,
  exportSaved: mocks.exportSaved,
  importSaved: vi.fn(),
}));
vi.mock('@/entities/closed-tab', () => ({
  listClosedTabs: async () => mocks.closedTabs,
  importClosedTabs: vi.fn(),
}));
vi.mock('@/entities/search-query', () => ({
  SEARCH_HISTORY_KEY: 'searchHistory',
  listSearchHistory: async () => mocks.searchHistory,
  importSearchHistory: vi.fn(),
}));
vi.mock('@/entities/snapshot', () => ({
  listHistory: async () => mocks.snapshots,
  importHistory: vi.fn(),
}));
vi.mock('@/features/watch-digest', () => ({ DIGEST_TOLD_KEY: 'digestTold' }));
vi.mock('@/shared/browser', () => ({
  browser: {
    storage: {
      sync: { get: async () => mocks.syncSettings },
      local: { get: async () => mocks.localSettings },
    },
  },
}));

describe('full backup export', () => {
  beforeEach(() => {
    mocks.exportSaved
      .mockReset()
      .mockImplementation(async (ids: ReadonlySet<string>) => [...ids].map((id) => ({ id })));
  });

  it('includes every exportable section and all saved items', async () => {
    const now = new Date(2026, 11, 15, 8, 0).getTime();

    const file = await createFullBackupFile(now);
    const contents = JSON.parse(file.text);

    expect(file.fileName).toBe('tabsurd-2026-12-15.json');
    expect(contents).toMatchObject({
      format: 'tabsurd',
      version: 1,
      exportedAt: now,
      saved: [{ id: 'saved-one' }, { id: 'saved-two' }],
      settings: { sync: mocks.syncSettings, local: { theme: 'dark' } },
      history: { snapshots: mocks.snapshots, closedTabs: mocks.closedTabs },
      searchHistory: mocks.searchHistory,
    });
  });
});
