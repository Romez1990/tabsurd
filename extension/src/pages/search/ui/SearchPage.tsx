import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import CloseIcon from '@mui/icons-material/Close';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { savedItemPageUrl } from '@/entities/saved';
import { forgetSearch, listSearchHistory, rememberSearch, type SearchQuery, suggest } from '@/entities/search-query';
import { localServiceClient, ServiceUnreachableError } from '@/shared/api';
import { browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import {
  type Condition,
  displayPath,
  formatCount,
  formatDateTime,
  mentionedSources,
  parseQuery,
  SEARCH_SOURCES,
  SearchSyntaxError,
} from '@/shared/lib';
import { Favicon, SMART_SEARCH_HINT, SmartHint, Thumbnail, usePaging } from '@/shared/ui';
import {
  ARCHIVE_SHOWN_LIMIT,
  type Direction,
  EVERYTHING,
  type Found,
  NUMBER_SORTS,
  SOURCE_TITLES,
  type Sort,
  type Source,
  search,
} from '../model/collect';
import { EMPTY_STATE, fitSort, readState, type SearchState, writeState } from '../model/url-state';

/** "Search" (docs/extension/pages/search.md): tabs and archive in one list, "smart search" on Enter. */
export function SearchPage() {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<SearchQuery[]>([]);
  const [sources, setSources] = useState<Source[]>(EMPTY_STATE.sources);
  const [connected, setConnected] = useState(false);
  const [sort, setSort] = useState<Sort>('relevance');
  const [direction, setDirection] = useState<Direction>('desc');
  const [ran, setRan] = useState<SearchState | null>(null);
  const [results, setResults] = useState<Found[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [disabled, setDisabled] = useState<Source[]>([]);
  const connectedRef = useRef(false);
  const generation = useRef(0);

  /** Shows the search from the state; the caller changes the address. */
  async function show(wanted: SearchState) {
    const turn = ++generation.current;
    const archiveOn = wanted.sources.includes('archive') && connectedRef.current;
    const state = { ...wanted, sort: fitSort(wanted.sort, wanted.query, archiveOn) };
    setError('');
    setNote('');
    setInput(state.query ?? '');
    setSources(state.sources);
    setSort(state.sort);
    setDirection(state.direction);
    if (state.query === null) {
      setRan(null);
      setResults([]);
      setDisabled([]);
      return;
    }
    let condition: Condition;
    try {
      condition = parseQuery(state.query) ?? EVERYTHING;
    } catch (e) {
      if (!(e instanceof SearchSyntaxError)) throw e;
      setError(e.message);
      return;
    }
    const active = state.sources.filter((s) => s !== 'archive' || connectedRef.current);
    setDisabled(mentionedSources(condition).filter((s) => !active.includes(s)));
    setBusy(true);
    try {
      const outcome = await search(condition, active, state.sort, state.direction);
      if (turn !== generation.current) return;
      setResults(outcome.results);
      setRan(state);
      if (outcome.archiveError) setNote(`Архив: ${outcome.archiveError}`);
      else if (outcome.archiveTotal > ARCHIVE_SHOWN_LIMIT)
        setNote(`В архиве найдено ${outcome.archiveTotal}, показаны ${ARCHIVE_SHOWN_LIMIT} лучших: уточните запрос`);
    } finally {
      if (turn === generation.current) setBusy(false);
    }
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: subscribes once; `show` always reads the current address.
  useEffect(() => {
    void listSearchHistory().then(setHistory);
    void getSettings().then((s) => {
      connectedRef.current = Boolean(s.localServiceKey);
      setConnected(connectedRef.current);
      void show(stateOfAddress());
    });
    // "Back" and "Forward": search from the address, without a new entry in the query history.
    const onPop = () => location.hash.startsWith('#search') && void show(stateOfAddress());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  /** Running a search: Enter, a history pick, a filter or sorting make a new entry and go to the first page. */
  async function run(query: string, options: Partial<Pick<SearchState, 'sort' | 'sources' | 'direction'>> = {}) {
    let condition: Condition | null;
    try {
      condition = parseQuery(query);
    } catch (e) {
      if (!(e instanceof SearchSyntaxError)) throw e;
      setError(e.message);
      return;
    }
    // An empty query is "show everything": it is run, but not kept in the history.
    if (condition) setHistory(await rememberSearch(query));
    const text = condition ? query : '';
    const nextSources = options.sources ?? sources;
    const archiveOn = nextSources.includes('archive') && connected;
    const state = {
      query: text,
      sources: nextSources,
      sort: fitSort(options.sort ?? sort, text, archiveOn),
      direction: options.direction ?? direction,
      page: 1,
    };
    pushAddress(state);
    await show(state);
  }

  /** Filters and sorting run the search at once only if the text has not changed since the last search. */
  function rerun(options: Partial<Pick<SearchState, 'sort' | 'sources' | 'direction'>>) {
    if (ran?.query != null && input === ran.query) void run(ran.query, options);
  }

  const { visible, footer } = usePaging(results, {
    storageKey: 'tabsurd.searchPaging',
    page: ran?.page ?? 1,
    onPageChange: (page) => {
      if (!ran) return;
      const state = { ...ran, page };
      setRan(state);
      pushAddress(state);
    },
  });
  const options = suggest(history, input).map((item) => item.query);
  const archiveOn = sources.includes('archive') && connected;

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Autocomplete
          freeSolo
          fullWidth
          options={options}
          filterOptions={(o) => o}
          inputValue={input}
          onInputChange={(_, value) => setInput(value)}
          onChange={(_, value) => {
            if (typeof value === 'string' && value) {
              setInput(value);
              void run(value);
            }
          }}
          renderOption={({ key, ...props }, option) => (
            <Box component="li" key={key} {...props} sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{option}</span>
              <IconButton
                size="small"
                aria-label="Забыть запрос"
                onClick={(e) => {
                  e.stopPropagation();
                  void forgetSearch(option).then(setHistory);
                }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              autoFocus
              placeholder="Поиск: Enter — найти"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !(e.nativeEvent as KeyboardEvent).isComposing) {
                  e.preventDefault();
                  void run(input);
                }
              }}
            />
          )}
        />
        <SmartHint rows={SMART_SEARCH_HINT} />
      </Stack>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {SEARCH_SOURCES.map((source) => (
          <FormControlLabel
            key={source}
            label={SOURCE_TITLES[source]}
            disabled={source === 'archive' && !connected}
            control={
              <Checkbox
                size="small"
                checked={sources.includes(source) && (source !== 'archive' || connected)}
                onChange={(_, checked) => {
                  const next = checked ? [...sources, source] : sources.filter((x) => x !== source);
                  setSources(next);
                  rerun({ sources: next });
                }}
              />
            }
          />
        ))}
        <Box sx={{ flex: 1 }} />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={sort}
          onChange={(_, value: Sort | null) => {
            if (!value) return;
            setSort(value);
            rerun({ sort: value });
          }}
        >
          <ToggleButton value="relevance">По совпадению</ToggleButton>
          <ToggleButton value="date">По дате</ToggleButton>
          {archiveOn &&
            NUMBER_SORTS.map((value) => (
              <ToggleButton key={value} value={value}>
                {SORT_TITLES[value]}
              </ToggleButton>
            ))}
        </ToggleButtonGroup>
        <IconButton
          size="small"
          aria-label={direction === 'desc' ? 'По убыванию' : 'По возрастанию'}
          title={direction === 'desc' ? 'По убыванию' : 'По возрастанию'}
          onClick={() => {
            const next = direction === 'desc' ? 'asc' : 'desc';
            setDirection(next);
            rerun({ direction: next });
          }}
        >
          {direction === 'desc' ? <ArrowDownwardIcon /> : <ArrowUpwardIcon />}
        </IconButton>
      </Stack>
      {!connected && (
        <Typography variant="body2" color="text.secondary">
          Архив ищется, когда профиль подключён к Tidy Reel (Настройки).
        </Typography>
      )}
      {disabled.length > 0 && (
        <Typography variant="body2" color="warning.main">
          {disabled.map((s) => `«${SOURCE_TITLES[s]}»`).join(', ')} выключены в фильтрах
        </Typography>
      )}
      {busy && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}
      {note && (
        <Alert severity="info" onClose={() => setNote('')}>
          {note}
        </Alert>
      )}
      {ran && !busy && (
        <Typography variant="body2" color="text.secondary">
          Найдено: {results.length}
        </Typography>
      )}
      <Stack spacing={1}>
        {visible.map((found) => (
          <ResultRow key={found.key} found={found} onMessage={setNote} />
        ))}
      </Stack>
      {footer}
    </Stack>
  );
}

const SORT_TITLES: Partial<Record<Sort, string>> = {
  views: 'По просмотрам',
  likes: 'По лайкам',
  popularity: 'По популярности',
};

/** Search in the address after `#search` (docs/extension/pages/search.md, section 4). */
function stateOfAddress(): SearchState {
  const at = location.hash.indexOf('?');
  return at < 0 ? EMPTY_STATE : readState(location.hash.slice(at));
}

function pushAddress(state: SearchState) {
  const hash = `#search${writeState(state)}`;
  if (location.hash !== hash) history.pushState(null, '', hash);
}

/**
 * One result (docs/extension/pages/search.md, section 3): no text buttons, a click on the row acts and the wheel does
 * the same in the background where that makes sense. What is inside the row (the path, the page icon, the shortcuts)
 * does its own thing.
 */
function ResultRow({ found, onMessage }: { found: Found; onMessage: (text: string) => void }) {
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const isArchive = found.source === 'archive';
  const act = (background: boolean) => {
    if (isArchive) return void archiveAction(found.fileId, 'open').then((m) => m && onMessage(m));
    void goTo(found, background);
  };
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1 }}>
      <Stack
        direction="row"
        spacing={1.5}
        onClick={() => act(false)}
        // The wheel does not make sense for an open tab: it only switches to it.
        onAuxClick={(e) => e.button === 1 && found.source !== 'open' && act(true)}
        sx={{ alignItems: 'center', cursor: 'pointer' }}
      >
        {isArchive ? <Thumbnail url={found.thumbnailUrl} /> : <Favicon url={found.url} size={16} />}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap title={found.title}>
            {found.title}
          </Typography>
          {isArchive ? (
            <Tooltip title="Показать в папке">
              <Link
                component="button"
                variant="body2"
                color="text.secondary"
                underline="hover"
                noWrap
                sx={{ display: 'block', maxWidth: '100%', textAlign: 'left' }}
                onClick={(e) => {
                  e.stopPropagation();
                  void archiveAction(found.fileId, 'show').then((m) => m && onMessage(m));
                }}
              >
                {displayPath(found.path)}
              </Link>
            </Tooltip>
          ) : (
            <Typography variant="body2" color="text.secondary" noWrap>
              {found.url}
              {found.source === 'saved' && found.group ? ` · ${found.group}` : ''}
            </Typography>
          )}
          {isArchive && numbersLine(found) && (
            <Typography variant="body2" color="text.secondary" noWrap>
              {numbersLine(found)}
            </Typography>
          )}
        </Box>
        <Chip size="small" label={SOURCE_TITLES[found.source]} />
        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          {found.date ? formatDateTime(found.date) : ''}
        </Typography>
        {isArchive && found.pageUrl && <VideoPageButton url={found.pageUrl} />}
      </Stack>
      {isArchive && found.shortcuts.length > 0 && (
        <>
          <ButtonBase
            onClick={() => setShortcutsOpen((o) => !o)}
            aria-expanded={shortcutsOpen}
            sx={{ color: 'text.secondary', typography: 'body2', borderRadius: 1 }}
          >
            Ярлыков: {found.shortcuts.length}
            {shortcutsOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </ButtonBase>
          <Collapse in={shortcutsOpen}>
            {found.shortcuts.map((path) => (
              <Tooltip key={path} title="Показать в папке">
                <Link
                  component="button"
                  variant="body2"
                  color="text.secondary"
                  underline="hover"
                  sx={{ display: 'block', maxWidth: '100%', pl: 2, textAlign: 'left' }}
                  onClick={() => void archiveAction(found.fileId, 'show', path).then((m) => m && onMessage(m))}
                >
                  {displayPath(path)}
                </Link>
              </Tooltip>
            ))}
          </Collapse>
        </>
      )}
    </Paper>
  );
}

/** The page the video was downloaded from: a click opens it and goes there, the wheel opens it in the background. */
function VideoPageButton({ url }: { url: string }) {
  return (
    <Tooltip title="Открыть страницу видео">
      <IconButton
        size="small"
        aria-label="Открыть страницу видео"
        onClick={(e) => {
          e.stopPropagation();
          void browser.tabs.create({ url, active: true });
        }}
        onAuxClick={(e) => {
          e.stopPropagation();
          if (e.button === 1) void browser.tabs.create({ url, active: false });
        }}
      >
        <OpenInNewIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}

/** "1,2 млн просмотров · 34 тыс. лайков · популярность 92": only what the site gave. */
function numbersLine(found: Extract<Found, { source: 'archive' }>): string {
  const parts: string[] = [];
  if (found.viewCount !== null) parts.push(formatCount(found.viewCount, ['просмотр', 'просмотра', 'просмотров']));
  if (found.likeCount !== null) parts.push(formatCount(found.likeCount, ['лайк', 'лайка', 'лайков']));
  if (found.popularity !== null) parts.push(`популярность ${Math.round(found.popularity)}`);
  return parts.join(' · ');
}

/** `shortcut` (with "show"): the path of one of the video's shortcuts to select instead of the video. */
async function archiveAction(fileId: number, action: 'open' | 'show', shortcut?: string): Promise<string | undefined> {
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

async function goTo(found: Found, background: boolean): Promise<string | undefined> {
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
