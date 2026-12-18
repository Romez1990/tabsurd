import Alert from '@mui/material/Alert';
import Slider from '@mui/material/Slider';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { type ReactNode, useEffect, useState } from 'react';
import {
  type GroupKind,
  listGroups,
  listVideos,
  reportGroups,
  reportVideos,
  type VideoSort,
  type WatchFilter,
  type WatchKind,
  type WatchOrigin,
  type WatchSource,
} from '@/entities/watch';
import { useServerStatus } from '@/shared/api';
import { useSettings } from '@/shared/config';
import { ServiceDown, useBrowserTabTitle, withPageSize } from '@/shared/ui';
import { filterOf, readVideosState, TAB_TITLES, TABS, type VideosState, writeVideosState } from '../model/view-state';
import { GroupList, LIST_LIMIT, useReport, VideoList } from './lists';
import { AboutMePanel, DigestPanel } from './stats';

/**
 * The pages of videos and statistics (docs/extension/pages/videos.md): the tabs of the viewing statistics, one filter
 * bar for all of them (tidy-reel/docs/Prime Time/vlc_tracking.md, section 5). Only in a profile connected to Tidy Reel.
 */
export function VideosPage() {
  const settings = useSettings();
  const online = useServerStatus('local') === 'online';
  const [state, setState] = useState(stateOfAddress);
  useBrowserTabTitle({ detail: settings?.localServiceKey ? TAB_TITLES[state.tab] : undefined });
  const [message, setMessage] = useState('');
  useEffect(() => {
    const onHash = () => setState(stateOfAddress());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const change = (next: Partial<VideosState>) => {
    const merged = { ...state, ...next };
    setState(merged);
    history.replaceState(
      null,
      '',
      new URLSearchParams(location.hash.split('?')[1]).has('page_size')
        ? withPageSize(`#videos${writeVideosState(merged)}`, location.hash)
        : `#videos${writeVideosState(merged)}`,
    );
  };
  if (!settings) return null;
  if (!settings.localServiceKey)
    return (
      <Alert severity="info">Статистика просмотров есть только в профиле, подключённом к Tidy Reel (Настройки).</Alert>
    );

  return (
    <Stack spacing={2}>
      <Tabs value={state.tab} variant="scrollable">
        {TABS.map((tab) => (
          <Tab component="a" href={`#videos/${tab}`} key={tab} value={tab} label={TAB_TITLES[tab]} />
        ))}
      </Tabs>
      <FilterBar state={state} onChange={change} />
      <ServiceDown online={online}>
        <TabContent state={state} onChange={change} onMessage={setMessage} />
      </ServiceDown>
      <Snackbar open={Boolean(message)} autoHideDuration={6000} onClose={() => setMessage('')} message={message} />
    </Stack>
  );
}

function stateOfAddress(): VideosState {
  return readVideosState(location.hash.slice('#videos'.length));
}

/** Source, place of the VLC files and kind of the sessions; by default only the archive. */
function FilterBar({ state, onChange }: { state: VideosState; onChange: (next: Partial<VideosState>) => void }) {
  return (
    <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
      <Toggles<WatchSource>
        value={state.source}
        options={[
          ['vlc', 'VLC'],
          ['browser', 'Браузер'],
        ]}
        onChange={(source) => onChange({ source })}
      />
      <Toggles<WatchOrigin>
        value={state.origin}
        options={[
          ['archive', 'Архив'],
          ['flat', 'Плоские'],
          ['external', 'Внешние'],
        ]}
        onChange={(origin) => onChange({ origin })}
      />
      <Toggles<WatchKind>
        value={state.kind}
        options={[
          ['view', 'Просмотр'],
          ['review', 'Разбор'],
        ]}
        onChange={(kind) => kind.length && onChange({ kind })}
      />
    </Stack>
  );
}

function Toggles<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T[];
  options: [T, string][];
  onChange: (value: T[]) => void;
}) {
  return (
    <ToggleButtonGroup size="small" value={value} onChange={(_, next: T[]) => onChange(next)}>
      {options.map(([option, title]) => (
        <ToggleButton key={option} value={option}>
          {title}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

function TabContent({
  state,
  onChange,
  onMessage,
}: {
  state: VideosState;
  onChange: (next: Partial<VideosState>) => void;
  onMessage: (text: string) => void;
}) {
  const filter = filterOf(state);
  const key = JSON.stringify(filter);
  switch (state.tab) {
    case 'undownloaded':
      return <Undownloaded filter={filter} onMessage={onMessage} />;
    case 'downloaded':
      return <Downloaded filter={filter} onMessage={onMessage} />;
    case 'top':
      return <Top state={state} onChange={onChange} onMessage={onMessage} />;
    case 'channels':
      return <Groups kinds={['model', 'channel']} filter={filter} onMessage={onMessage} />;
    case 'all':
      return <AllVideos filter={filter} onMessage={onMessage} />;
    case 'me':
      return <AboutMePanel key={key} filter={filter} />;
    case 'digest':
      return (
        <Stack spacing={2}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={state.period}
            onChange={(_, period: 'week' | 'month' | null) => period && onChange({ period })}
          >
            <ToggleButton value="week">Неделя</ToggleButton>
            <ToggleButton value="month">Месяц</ToggleButton>
          </ToggleButtonGroup>
          <DigestPanel key={`${state.period}:${key}`} period={state.period} filter={filter} onMessage={onMessage} />
        </Stack>
      );
  }
}

type Props = { filter: WatchFilter; onMessage: (text: string) => void };

/** «Нескачанные»: two tabs, the most interesting on top (videos.md, section 1, items 1 and 2). */
function Undownloaded({ filter, onMessage }: Props) {
  const [report, setReport] = useState<'opened_not_watched' | 'watched_not_downloaded'>('watched_not_downloaded');
  return (
    <Stack spacing={2}>
      <ToggleButtonGroup size="small" exclusive value={report} onChange={(_, next) => next && setReport(next)}>
        <ToggleButton value="watched_not_downloaded">Часто смотрел, но не скачал</ToggleButton>
        <ToggleButton value="opened_not_watched">Часто открывал, но не посмотрел</ToggleButton>
      </ToggleButtonGroup>
      <VideoList
        load={() => reportVideos(report, { ...filter, limit: LIST_LIMIT, offset: 0 })}
        loadKey={`${report}:${JSON.stringify(filter)}`}
        withDownload={report === 'watched_not_downloaded'}
        empty="Таких видео нет"
        onMessage={onMessage}
      />
    </Stack>
  );
}

/** «Скачанные»: the newest downloads first, then the most interesting categories and tags (item 3). */
function Downloaded({ filter, onMessage }: Props) {
  return (
    <Stack spacing={3}>
      <Block title="Скачанные видео">
        <WatchVideos filter={filter} sort="downloaded" downloaded onMessage={onMessage} />
      </Block>
      <Groups kinds={['category', 'tag']} filter={filter} onMessage={onMessage} />
    </Stack>
  );
}

/** «Топ»: for all time or the period of the slider, with «Растёт интерес» and «Забытые любимые» (item 4). */
function Top({
  state,
  onChange,
  onMessage,
}: {
  state: VideosState;
  onChange: (next: Partial<VideosState>) => void;
  onMessage: (text: string) => void;
}) {
  const filter = filterOf(state, Date.now(), true);
  const plain = filterOf(state);
  return (
    <Stack spacing={3}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', maxWidth: 480 }}>
        <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
          {state.months ? `За ${state.months} мес.` : 'За всё время'}
        </Typography>
        <Slider
          size="small"
          min={0}
          max={24}
          step={1}
          value={state.months}
          onChange={(_, months) => onChange({ months: months as number })}
          aria-label="Период"
        />
      </Stack>
      <Block title="Топ видео">
        <WatchVideos filter={filter} sort="interest" onMessage={onMessage} />
      </Block>
      <Block title="Растёт интерес">
        <VideoList
          load={() => reportVideos('rising', { ...plain, limit: LIST_LIMIT, offset: 0 })}
          loadKey={`rising:${JSON.stringify(plain)}`}
          empty="Пока ничего не растёт"
          onMessage={onMessage}
        />
        <InsightGroups report="rising" filter={plain} onMessage={onMessage} />
      </Block>
      <Block title="Забытые любимые">
        <VideoList
          load={() => reportVideos('forgotten', { ...plain, limit: LIST_LIMIT, offset: 0 })}
          loadKey={`forgotten:${JSON.stringify(plain)}`}
          empty="Забытых любимых нет"
          onMessage={onMessage}
        />
        <InsightGroups report="forgotten" filter={plain} onMessage={onMessage} />
      </Block>
    </Stack>
  );
}

function InsightGroups({ report, filter, onMessage }: Props & { report: 'rising' | 'forgotten' }) {
  const groups = useReport(
    async () => [
      ...(await reportGroups(report, 'model', { ...filter, limit: 20, offset: 0 })),
      ...(await reportGroups(report, 'channel', { ...filter, limit: 20, offset: 0 })),
    ],
    `${report}:${JSON.stringify(filter)}`,
  );
  if (groups.data?.length === 0) return null;
  return (
    <Stack spacing={1} sx={{ mt: 1 }}>
      <Typography variant="subtitle2">Модели и каналы</Typography>
      <GroupList
        groups={groups.data}
        error={groups.error}
        filter={filter}
        empty=""
        onMessage={onMessage}
        onChanged={groups.reload}
      />
    </Stack>
  );
}

/** «Все видео» with the filters of the service: site, downloaded, profile (item 6). */
function AllVideos({ filter, onMessage }: Props) {
  const [downloaded, setDownloaded] = useState<'all' | 'yes' | 'no'>('all');
  const [profile, setProfile] = useState<'' | 'watches_long' | 'opens_often' | 'both'>('');
  const [site, setSite] = useState('');
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={downloaded}
          onChange={(_, next) => next && setDownloaded(next)}
        >
          <ToggleButton value="all">Все</ToggleButton>
          <ToggleButton value="yes">Скачанные</ToggleButton>
          <ToggleButton value="no">Нескачанные</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" exclusive value={profile} onChange={(_, next) => setProfile(next ?? '')}>
          <ToggleButton value="watches_long">Смотрю подолгу</ToggleButton>
          <ToggleButton value="opens_often">Часто открываю</ToggleButton>
          <ToggleButton value="both">И то и другое</ToggleButton>
        </ToggleButtonGroup>
        <SiteField value={site} onChange={setSite} />
      </Stack>
      <WatchVideos
        filter={filter}
        sort="interest"
        {...(downloaded === 'all' ? {} : { downloaded: downloaded === 'yes' })}
        {...(profile ? { profile } : {})}
        {...(site ? { site } : {})}
        onMessage={onMessage}
      />
    </Stack>
  );
}

function SiteField({ value, onChange }: { value: string; onChange: (site: string) => void }) {
  return (
    <ToggleButtonGroup size="small" exclusive value={value} onChange={(_, next) => onChange(next ?? '')}>
      {['YouTube', 'PornHub', 'TikTok', 'Redgifs', 'SpankBang'].map((site) => (
        <ToggleButton key={site} value={site}>
          {site}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** A list of `GET /api/watch/videos`: the play queue of VLC repeats it, when no filter of the extension narrows it. */
function WatchVideos({
  filter,
  sort,
  downloaded,
  profile,
  site,
  onMessage,
}: Props & {
  sort: VideoSort;
  downloaded?: boolean;
  profile?: 'watches_long' | 'opens_often' | 'both';
  site?: string;
}) {
  const query = {
    ...filter,
    sort,
    ...(downloaded === undefined ? {} : { downloaded }),
    ...(profile ? { profile } : {}),
    ...(site ? { site } : {}),
  };
  const repeatable = downloaded === undefined && !profile && !site;
  return (
    <VideoList
      load={() => listVideos({ ...query, limit: LIST_LIMIT, offset: 0 })}
      loadKey={JSON.stringify(query)}
      {...(repeatable
        ? {
            queueOf: (offset: number) => ({
              page: 'Статистика просмотров',
              request: {
                op: 'watch' as const,
                sort,
                descending: true,
                since: filter.since ?? null,
                source: filter.source ?? null,
                origin: filter.origin ?? null,
                kind: filter.kind ?? null,
              },
              offset,
            }),
          }
        : {})}
      empty="Видео нет"
      onMessage={onMessage}
    />
  );
}

/** Rankings of groups (item 5 and the categories of item 3). */
function Groups({ kinds, filter, onMessage }: Props & { kinds: GroupKind[] }) {
  return (
    <Stack spacing={3}>
      {kinds.map((kind) => (
        <Block key={kind} title={GROUP_TITLES[kind]}>
          <GroupRanking kind={kind} filter={filter} onMessage={onMessage} />
        </Block>
      ))}
    </Stack>
  );
}

const GROUP_TITLES: Record<GroupKind, string> = {
  model: 'Модели',
  channel: 'Каналы без папки',
  tag: 'Теги',
  category: 'Категории',
};

function GroupRanking({ kind, filter, onMessage }: Props & { kind: GroupKind }) {
  const groups = useReport(
    () => listGroups(kind, { ...filter, limit: 50, offset: 0 }),
    `${kind}:${JSON.stringify(filter)}`,
  );
  return (
    <GroupList
      groups={groups.data}
      error={groups.error}
      filter={filter}
      empty="Нет"
      onMessage={onMessage}
      onChanged={groups.reload}
    />
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack spacing={1}>
      <Typography variant="h6">{title}</Typography>
      {children}
    </Stack>
  );
}
