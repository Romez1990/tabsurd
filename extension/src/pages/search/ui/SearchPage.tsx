import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import CloseIcon from '@mui/icons-material/Close';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { trashSavedTabAt } from '@/entities/saved';
import { forgetSearch, listSearchHistory, rememberSearch, type SearchQuery, suggest } from '@/entities/search-query';
import { type QueueStart, SourceButton } from '@/entities/watch';
import { type LocalServiceSchemas, useServerStatus } from '@/shared/api';
import { getSettings } from '@/shared/config';
import {
  type Condition,
  errorText,
  type Hotkey,
  mentionedSources,
  parseQuery,
  SEARCH_FIELD_ATTRIBUTE,
  SEARCH_SOURCES,
  SearchSyntaxError,
} from '@/shared/lib';
import {
  AsyncIconButton,
  SMART_SEARCH_HINT,
  SmartHint,
  selectionHotkeys,
  useBrowserTabTitle,
  usePageHotkeys,
  useRowSelection,
  useServerPaging,
  useUndo,
  withPageSize,
} from '@/shared/ui';
import { openFound } from '../model/actions';
import {
  type Direction,
  EVERYTHING,
  type Found,
  NUMBER_SORTS,
  type SearchLoader,
  SOURCE_TITLES,
  type Sort,
  type Source,
  search,
} from '../model/collect';
import { EMPTY_STATE, fitSort, readState, type SearchState, writeState } from '../model/url-state';
import { ResultCard } from './ResultCard';
import { ResultRow } from './ResultRow';

/** "Search" (docs/extension/pages/search.md): tabs and archive in one list, "smart search" on Enter. */
export function SearchPage() {
  const [input, setInput] = useState('');
  const [titleQuery, setTitleQuery] = useState(() => stateOfAddress().query);
  const [history, setHistory] = useState<SearchQuery[]>([]);
  const [sources, setSources] = useState<Source[]>(EMPTY_STATE.sources);
  const [connected, setConnected] = useState(false);
  const [sort, setSort] = useState<Sort>('relevance');
  const [direction, setDirection] = useState<Direction>('desc');
  const [continuation, setContinuation] = useState<QueueStart>();
  const [ran, setRan] = useState<SearchState | null>(null);
  useBrowserTabTitle({ query: titleQuery });
  const [loader, setLoader] = useState<SearchLoader | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [disabled, setDisabled] = useState<Source[]>([]);
  const connectedRef = useRef(false);
  // While Tidy Reel does not answer, the archive is not searched: the checkbox is off with a hint
  // (docs/extension/technologies.md, section 2.6.1). A ref, because `show` outlives renders.
  const onlineRef = useRef(true);
  const localOnline = useServerStatus('local');
  const generation = useRef(0);

  /** Shows the search from the state; the caller changes the address. */
  async function show(wanted: SearchState) {
    const turn = ++generation.current;
    const archiveOn = wanted.sources.includes('archive') && connectedRef.current && onlineRef.current;
    const state = { ...wanted, sort: fitSort(wanted.sort, wanted.query, archiveOn) };
    setError('');
    setNote('');
    setInput(state.query ?? '');
    setSources(state.sources);
    setSort(state.sort);
    setDirection(state.direction);
    if (state.query === null) {
      setTitleQuery(null);
      setBusy(false);
      setRan(null);
      setLoader(null);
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
    const active = state.sources.filter((s) => s !== 'archive' || (connectedRef.current && onlineRef.current));
    setDisabled(mentionedSources(condition).filter((s) => !active.includes(s)));
    setTitleQuery(state.query);
    setLoader(null);
    setBusy(true);
    try {
      const outcome = await search(condition, active, state.sort, state.direction, state.query, (message) => {
        if (turn === generation.current) setNote(`Архив: ${message}`);
      });
      if (turn !== generation.current) return;
      setContinuation(
        active.includes('archive')
          ? {
              page: state.query,
              offset: 0,
              request: {
                op: 'search',
                query: condition as LocalServiceSchemas['SearchRequest']['query'],
                sort: state.sort,
                direction: state.direction,
                page_size: 100,
              },
            }
          : undefined,
      );
      setLoader(() => outcome);
      setRan(state);
    } catch (e) {
      if (turn === generation.current) setError(errorText(e));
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
    const restoreSearch = () => {
      if (location.hash.split('?')[0] === '#search') void show(stateOfAddress());
    };
    window.addEventListener('hashchange', restoreSearch);
    return () => window.removeEventListener('hashchange', restoreSearch);
  }, []);

  // The live server state: while it is still being read (`undefined`), the archive works as before.
  useEffect(() => {
    onlineRef.current = localOnline === undefined || localOnline === 'online';
  }, [localOnline]);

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
    const archiveOn = nextSources.includes('archive') && connected && onlineRef.current;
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
    if (ran?.query != null && input === ran.query) return run(ran.query, options);
    return;
  }

  const {
    visible,
    footer,
    view,
    cardSize,
    turnPage,
    total,
    loading,
    error: pageError,
  } = useServerPaging(loader, {
    resetKey: String(generation.current),
    enabled: stateOfAddress().query !== null,
    views: true,
    page: ran?.page ?? 1,
    onPageChange: (page) => {
      if (!ran) return;
      const state = { ...ran, page };
      setRan(state);
      pushAddress(state);
    },
  });
  const { selected, move } = useRowSelection(visible.map((found) => found.key));
  const { offerUndo, undoNotice } = useUndo((e) => setError(errorText(e)));
  const hotkeys: Hotkey[] = [
    ...selectionHotkeys(move),
    {
      keys: ['Enter'],
      shown: 'Enter',
      label: 'открыть',
      run: () => withSelected((found) => void openFound(found, false, setNote)),
    },
    { keys: ['Delete'], shown: 'Del', label: 'удалить вкладку из сохранённых', run: () => withSelected(trashFound) },
    { keys: ['ArrowLeft'], shown: '← →', label: 'страницы', run: () => turnPage(-1) },
    { keys: ['ArrowRight'], shown: '→', label: 'вперёд', secondary: true, run: () => turnPage(1) },
  ];
  const { hint, help } = usePageHotkeys(hotkeys);

  function withSelected(action: (found: Found) => void) {
    const found = visible.find((f) => f.key === selected);
    if (found) action(found);
  }

  /** Only a tab of a saved record can be removed here: it goes to the trash, the list is searched again. */
  function trashFound(found: Found) {
    if (found.source !== 'saved' || !ran) return;
    void trashSavedTabAt(found.savedId, found.tabIndex, Date.now())
      .then((undo) => {
        if (!undo) return;
        offerUndo('Вкладка в корзине', async () => {
          await undo();
          await show(ran);
        });
        return show(ran);
      })
      .catch((e: unknown) => setError(errorText(e)));
  }
  const options = suggest(history, input).map((item) => item.query);
  const archiveOn = sources.includes('archive') && connected && (localOnline === undefined || localOnline === 'online');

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
              <AsyncIconButton
                size="small"
                aria-label="Забыть запрос"
                onClick={(e) => {
                  e.stopPropagation();
                  return forgetSearch(option).then(setHistory);
                }}
              >
                <CloseIcon fontSize="small" />
              </AsyncIconButton>
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              {...{ [SEARCH_FIELD_ATTRIBUTE]: true }}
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
            disabled={source === 'archive' && !archiveOn}
            control={
              <Checkbox
                size="small"
                checked={sources.includes(source)}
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
          <ToggleButton value="interest">По интересу</ToggleButton>
          {archiveOn &&
            NUMBER_SORTS.map((value) => (
              <ToggleButton key={value} value={value}>
                {SORT_TITLES[value]}
              </ToggleButton>
            ))}
        </ToggleButtonGroup>
        <AsyncIconButton
          size="small"
          aria-label={direction === 'desc' ? 'По убыванию' : 'По возрастанию'}
          title={direction === 'desc' ? 'По убыванию' : 'По возрастанию'}
          onClick={() => {
            const next = direction === 'desc' ? 'asc' : 'desc';
            setDirection(next);
            return rerun({ direction: next });
          }}
        >
          {direction === 'desc' ? <ArrowDownwardIcon /> : <ArrowUpwardIcon />}
        </AsyncIconButton>
      </Stack>
      {!connected && (
        <Typography variant="body2" color="text.secondary">
          Архив ищется, когда профиль подключён к Tidy Reel (Настройки).
        </Typography>
      )}
      {connected && sources.includes('archive') && !archiveOn && (
        <Typography variant="body2" color="warning.main">
          Tidy Reel не отвечает: архив не ищется
        </Typography>
      )}
      {disabled.length > 0 && (
        <Typography variant="body2" color="warning.main">
          {disabled.map((s) => `«${SOURCE_TITLES[s]}»`).join(', ')} выключены в фильтрах
        </Typography>
      )}
      {(busy || loading) && <LinearProgress />}
      {pageError && <Alert severity="error">{pageError}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      {note && (
        <Alert severity="info" onClose={() => setNote('')}>
          {note}
        </Alert>
      )}
      {ran && !busy && !loading && !pageError && (
        <Typography variant="body2" color="text.secondary">
          Найдено: {total}
        </Typography>
      )}
      <SourceButton queue={loader ? continuation : undefined} />
      {view === 'grid' ? (
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize}px, 1fr))` }}>
          {visible.map((found) => (
            <ResultCard key={found.key} found={found} selected={found.key === selected} onMessage={setNote} />
          ))}
        </Box>
      ) : (
        <Stack spacing={1}>
          {visible.map((found) => (
            <ResultRow key={found.key} found={found} selected={found.key === selected} onMessage={setNote} />
          ))}
        </Stack>
      )}
      {footer}
      {hint}
      {undoNotice}
      {help}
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
  const hash = withPageSize(`#search${writeState(state)}`, location.hash);
  if (location.hash !== hash) history.pushState(null, '', hash);
}
