import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import LinearProgress from '@mui/material/LinearProgress';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { type ComponentType, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useAttention } from '@/entities/queue';
import { AttentionBanner } from '@/features/queue-attention';
import { ServerLamps } from '@/features/server-lamps';

import { HeaderSlot, TabTitleContext, useBrowserTabTitle, usePageHotkeys } from '@/shared/ui';
import { Player } from '@/widgets/player';
import { useWheelScroll } from './use-wheel-scroll';

/** Sections of the extension main page, by the address after `#`. */
const sections: Record<string, { title: string; page: ComponentType; hidden?: boolean }> = {
  search: {
    title: 'Поиск',
    page: lazy(() => import('@/pages/search').then((module) => ({ default: module.SearchPage }))),
  },
  saved: {
    title: 'Сохранённые',
    page: lazy(() => import('@/pages/saved').then((module) => ({ default: module.SavedPage }))),
  },
  videos: {
    title: 'Видео',
    page: lazy(() => import('@/pages/videos').then((module) => ({ default: module.VideosPage }))),
  },
  duplicates: {
    title: 'Дубликаты',
    page: lazy(() => import('@/pages/duplicates').then((module) => ({ default: module.DuplicatesPage }))),
  },
  downloads: {
    title: 'Скачивание',
    page: lazy(() => import('@/pages/downloads').then((module) => ({ default: module.DownloadsPage }))),
  },
  recompress: {
    title: 'Сжатие',
    page: lazy(() => import('@/pages/recompress').then((module) => ({ default: module.RecompressPage }))),
  },
  windows: {
    title: 'Окна',
    page: lazy(() => import('@/pages/windows').then((module) => ({ default: module.WindowsPage }))),
  },
  recovery: {
    title: 'Восстановление',
    page: lazy(() => import('@/pages/recovery').then((module) => ({ default: module.RecoveryPage }))),
  },
  trash: {
    title: 'Корзина',
    page: lazy(() => import('@/pages/trash').then((module) => ({ default: module.TrashPage }))),
  },
  settings: {
    title: 'Настройки',
    page: lazy(() => import('@/pages/settings').then((module) => ({ default: module.SettingsPage }))),
  },
};
const SECTIONS_WITH_OWN_TITLE = new Set(['search', 'saved', 'videos', 'downloads', 'recompress', 'recovery']);
const DEFAULT_SECTION = 'windows';

export function AppRouter() {
  const [path, setPath] = useState(() => location.hash.split('?')[0]);
  const section = currentSection();
  const initial: Record<string, string> = { videos: '/undownloaded', duplicates: '/tabs', recovery: '/snapshots' };
  useEffect(() => {
    const onHash = () => setPath(location.hash.split('?')[0]);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const { page: Page, title } = sections[section] ?? sections[DEFAULT_SECTION]!;
  const queue = section === 'downloads' ? 'download' : section === 'recompress' ? 'recompress' : undefined;
  const needsDecision = useAttention()?.cases.some((item) => item.queue === queue) ?? false;
  // The common keys `/`, `Esc` and `?` work on every page; a page with keys of its own handles them first.
  const { help } = usePageHotkeys([]);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  useWheelScroll(menu);

  return (
    <>
      <AppBar position="sticky" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar sx={{ gap: 4 }}>
          <Typography
            variant="h6"
            component="a"
            href="app.html"
            sx={{ fontWeight: 700, color: 'inherit', textDecoration: 'none' }}
          >
            Tabsurd
          </Typography>
          {/* On a narrow screen the sections are scrolled by the wheel, without a scrollbar and arrows. */}
          <Tabs
            ref={menu}
            value={sections[section]?.hidden ? false : section}
            variant="scrollable"
            scrollButtons={false}
          >
            {Object.entries(sections)
              .filter(([, s]) => !s.hidden)
              .map(([name, s]) => (
                <Tab key={name} value={name} label={s.title} component="a" href={`#${name}${initial[name] ?? ''}`} />
              ))}
          </Tabs>
          {/* The saving mark of the page, then the server lamps (docs/extension/technologies.md, sections 2.6.3, 2.6.4). */}
          <Box ref={setHeaderSlot} sx={{ ml: 'auto' }} />
          <ServerLamps onOpenSettings={() => (location.hash = 'settings')} />
        </Toolbar>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: 3 }}>
        {/* "Needs your decision" sits on top of every page (docs/extension/queues.md, section 4). */}
        <AttentionBanner onOpen={(name) => (location.hash = name)} />
        <HeaderSlot.Provider value={headerSlot}>
          <TabTitleContext.Provider value={{ section: title, needsDecision }}>
            {!SECTIONS_WITH_OWN_TITLE.has(section) && <DefaultTabTitle />}
            <Suspense fallback={<LinearProgress />}>
              <Page key={path} />
            </Suspense>
          </TabTitleContext.Provider>
        </HeaderSlot.Provider>
      </Container>
      {help}
      {/* The player of what plays now, on every page (docs/extension/pages/player.md, section 1). */}
      <Player />
    </>
  );
}

function DefaultTabTitle() {
  useBrowserTabTitle();
  return null;
}

function currentSection(): string {
  const name = location.hash.slice(1).split(/[/?]/)[0] ?? '';
  return Object.hasOwn(sections, name) ? name : DEFAULT_SECTION;
}
