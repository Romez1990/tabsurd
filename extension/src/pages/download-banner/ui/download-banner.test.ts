import { afterEach, expect, it, vi } from 'vitest';
import { mountDownloadBannerPage } from './download-banner';

const { listen, action } = vi.hoisted(() => ({ listen: vi.fn(), action: vi.fn(async () => {}) }));
vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      connect: () => ({
        onMessage: { addListener: vi.fn() },
        onDisconnect: { addListener: vi.fn() },
        postMessage: vi.fn(),
      }),
    },
  },
}));
vi.mock('@/shared/page-status', async (original) => ({
  ...(await original<typeof import('@/shared/page-status')>()),
  watchVisiblePageStatus: listen,
  requestVisiblePageStatus: vi.fn(),
}));
vi.mock('@/shared/download-banner-actions', () => ({ DOWNLOAD_BANNER_MATCHES: 'matches', runBannerAction: action }));
vi.mock('@/shared/page-check', () => ({ readPageCheck: () => new Promise(() => {}), watchPageCheck: vi.fn() }));
vi.mock('@/shared/queue-attention-state', () => ({ watchAttention: vi.fn() }));
vi.mock('@/shared/server-state', () => ({ watchServerCases: vi.fn() }));
vi.mock('@/shared/tab-opening', () => ({ openNextTab: vi.fn() }));

class ElementStub {
  textContent = '';
  onclick?: () => void;
  children: ElementStub[] = [];
  setAttribute = vi.fn();
  append(...children: ElementStub[]) {
    this.children.push(...children);
  }
  replaceChildren(...children: ElementStub[]) {
    this.children = children;
  }
  hasChildNodes() {
    return this.children.length > 0;
  }
  find(text: string): ElementStub | undefined {
    if (this.textContent === text) return this;
    for (const child of this.children) {
      const match = child.find(text);
      if (match) return match;
    }
    return undefined;
  }
}

afterEach(() => vi.unstubAllGlobals());

it('shows the local file and plays it before metadata or watch statistics arrive', () => {
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), { visibilityState: 'visible', createElement: () => new ElementStub() }),
  );
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('location', { search: '?url=https://example.org/clip&tabId=1' });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
    },
  );
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => fn());
  const root = new ElementStub();
  mountDownloadBannerPage(root as unknown as HTMLElement);
  const render = listen.mock.lastCall?.[2];
  render({ kind: 'video', fileId: 8, status: { downloaded: 'clip.mp4', file_id: 8 } });
  expect(root.find('Уже скачано')).toBeDefined();
  root.find('Play')?.onclick?.();
  expect(action).toHaveBeenCalledWith({ kind: 'play', id: 8 });
  render({ kind: 'video', fileId: null, status: { downloaded: null, file_id: null } });
  expect(root.find('Play')).toBeUndefined();
  expect(root.find('Уже скачано')).toBeUndefined();
});
