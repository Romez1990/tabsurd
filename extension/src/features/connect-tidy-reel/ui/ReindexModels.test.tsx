import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useSettings } from '@/shared/config';
import { ReindexModels, ReindexModelsButton } from './ReindexModels';

vi.mock('@/shared/config', () => ({ useSettings: vi.fn() }));

const connected = { localServicePort: 47810, localServiceKey: 'key' };

function markup(settings: typeof connected | { localServiceKey: string }) {
  vi.mocked(useSettings).mockReturnValue(settings as ReturnType<typeof useSettings>);
  return renderToStaticMarkup(<ReindexModels />);
}

describe('the update models button of settings', () => {
  it('is not shown while the profile is not connected to Tidy Reel', () => {
    expect(markup({ localServiceKey: '' })).toBe('');
  });

  it('offers to update the models of the connected profile', () => {
    expect(markup(connected)).toContain('>Обновить модели</button>');
  });
});

describe('the states of the button', () => {
  const render = (props: Parameters<typeof ReindexModelsButton>[0]) =>
    renderToStaticMarkup(<ReindexModelsButton {...props} />);

  /** Whether the button itself is blocked; the styles of MUI name "disabled" too. */
  const isBlocked = (html: string) => /<button[^>]*\sdisabled/.test(html);

  it('is enabled when ready', () => {
    expect(isBlocked(render({ busy: false, error: undefined, onReindex: vi.fn() }))).toBe(false);
  });

  it('is blocked and says it is updating until the service answers', () => {
    const html = render({ busy: true, error: undefined, onReindex: vi.fn() });
    expect(isBlocked(html)).toBe(true);
    expect(html).toContain('>Обновляется…</button>');
  });

  it('tells why the update failed', () => {
    expect(render({ busy: false, error: 'Tidy Reel не отвечает', onReindex: vi.fn() })).toContain(
      'Tidy Reel не отвечает',
    );
  });
});
