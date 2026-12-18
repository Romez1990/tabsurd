import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HIDE_BANNER_MESSAGE, PAGE_CHANGED_MESSAGE } from '@/shared/site-banner-messages';
import { attachSiteBanner, closeSiteBanner } from './site-banner';

const listeners = new Set<(message: unknown) => void>();
vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      onMessage: {
        addListener: (listener: (message: unknown) => void) => listeners.add(listener),
        removeListener: (listener: (message: unknown) => void) => listeners.delete(listener),
      },
    },
  },
}));
vi.mock('@/shared/site-settings', () => ({ whenSiteSettingOff: () => vi.fn() }));

const frames = new Set<HTMLElement>();
function mount(kind: 'download' | 'saved') {
  const frame = { id: kind, remove: () => void frames.delete(frame) } as HTMLIFrameElement;
  attachSiteBanner(kind, frame, vi.fn());
}

beforeEach(() => {
  vi.stubGlobal('location', { href: 'https://example.com/video' });
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal('document', { documentElement: { append: (frame: HTMLElement) => frames.add(frame) } });
});

afterEach(() => {
  closeSiteBanner('download');
  closeSiteBanner('saved');
  vi.unstubAllGlobals();
});

it.each(['saved', 'download'] as const)('keeps only the download frame when %s arrives first', (first) => {
  mount(first);
  mount(first === 'saved' ? 'download' : 'saved');
  expect([...frames].map((frame) => frame.id)).toEqual(['download']);
  expect(listeners.size).toBe(1);
});

it.each(['saved', 'download'] as const)('removes the previous %s frame on navigation without a reload', (kind) => {
  mount(kind);
  location.href = 'https://example.com/other';
  for (const listener of listeners) listener({ type: PAGE_CHANGED_MESSAGE });
  expect(frames.size).toBe(0);
  expect(listeners.size).toBe(0);
});

it('allows a saved match after the local service goes offline', () => {
  mount('download');
  for (const listener of listeners) listener({ type: HIDE_BANNER_MESSAGE });
  mount('saved');
  expect([...frames].map((frame) => frame.id)).toEqual(['saved']);
});
