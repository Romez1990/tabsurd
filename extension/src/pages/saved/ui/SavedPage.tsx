import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SearchIcon from '@mui/icons-material/Search';
import WebAssetIcon from '@mui/icons-material/WebAsset';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import InputAdornment from '@mui/material/InputAdornment';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  addSaved,
  folderBranch,
  isLiveTab,
  listSaved,
  liveTabs,
  matchesQuery,
  moveSavedTab,
  pageKey,
  ROOT_FOLDER_ID,
  restoreSavedItem,
  SAVED_ITEM_DRAG_TYPE,
  type SavedFolder,
  type SavedItem,
  savedTitle,
  trashSavedItem,
  trashSavedTabAt,
  watchSavedFolders,
} from '@/entities/saved';
import { needsTitle, type PageCheck, PageStatus, usePageChecks } from '@/features/check-pages';
import { useSiteIcons } from '@/features/fetch-favicons';
import { openSaved as restoreSaved } from '@/features/restore-windows';
import { useSiteAccess } from '@/shared/browser';
import {
  errorText,
  formatDateTime,
  type Hotkey,
  hostOf,
  hotkeyTitle,
  mostCommonHostUrl,
  SEARCH_FIELD_ATTRIBUTE,
  singleFlight,
} from '@/shared/lib';
import { DragHandle, SortableItem, SortableList } from '@/shared/sortable';
import { openNextTab } from '@/shared/tab-opening';
import {
  AsyncButton,
  AsyncIconButton,
  Favicon,
  groupColor,
  LIST_ITEM_ATTRIBUTE,
  SELECTED_ROW_SX,
  selectionHotkeys,
  useBrowserTabTitle,
  usePageHotkeys,
  usePaging,
  useRowSelection,
  useUndo,
  useVisibleState,
} from '@/shared/ui';

import { FolderSidebar } from './FolderSidebar';

/** Site icons loaded by the extension, for sites missing from the Chrome icon cache. */
const SiteIconsContext = createContext<ReadonlyMap<string, string>>(new Map());

/** Loading for an expanded record: page checks (with titles) and icons; page status badges. */
interface Loader {
  loadItem: (item: SavedItem) => () => void;
  loadIcons: (urls: readonly string[]) => () => void;
  checks: ReadonlyMap<string, PageCheck>;
  recheck: (url: string) => void;
}
const LoaderContext = createContext<Loader>({
  loadItem: () => () => {},
  loadIcons: () => () => {},
  checks: new Map(),
  recheck: () => {},
});

/** The list pagination mode is remembered under this key. */

/** "Saved" (docs/extension/pages/saved.md, section 1): saved windows and groups with search by tabs. */
export function SavedPage() {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [query, setQuery] = useState('');
  const [folders, setFolders] = useVisibleState<SavedFolder[]>([]);
  const [selection, setSelection] = useState({ id: ROOT_FOLDER_ID, recursive: true });
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [access, requestAccess] = useSiteAccess();
  const { icons, load: loadIcons } = useSiteIcons(access);
  const { offerUndo, undoNotice } = useUndo((e) => setStatus({ text: `Ошибка: ${errorText(e)}`, error: true }));

  const opened = useOpenedItem();
  const reload = useCallback(() => void listSaved().then(setItems), []);
  useEffect(reload, [reload]);
  const reportError = useCallback((e: unknown) => setStatus({ text: `Ошибка: ${errorText(e)}`, error: true }), []);
  useEffect(() => watchSavedFolders(setFolders, reportError), [reportError, setFolders]);
  const linkedItem = opened && items.find((item) => item.id === opened.id);
  const [followedLink, setFollowedLink] = useState<OpenedItem>();
  const linkFolder = linkedItem && followedLink !== opened ? (linkedItem.folderId ?? ROOT_FOLDER_ID) : undefined;
  useEffect(() => {
    if (linkFolder === undefined) return;
    setSelection({ id: linkFolder, recursive: false });
    setQuery('');
    setFollowedLink(opened);
  }, [linkFolder, opened]);
  const selectedFolder =
    linkFolder ?? (folders.some((folder) => folder.id === selection.id) ? selection.id : ROOT_FOLDER_ID);
  useBrowserTabTitle({ detail: folders.find((folder) => folder.id === selectedFolder)?.name });
  const recursive = linkFolder === undefined && (selectedFolder !== selection.id || selection.recursive);
  const shown = useMemo(() => {
    const branch = recursive ? folderBranch(folders, selectedFolder) : new Set([selectedFolder]);
    return items.filter((item) => branch.has(item.folderId ?? ROOT_FOLDER_ID) && matchesQuery(item, query));
  }, [folders, selectedFolder, recursive, items, query]);
  const occupied = new Set([
    ...folders.map((folder) => folder.parentId),
    ...items.map((item) => item.folderId ?? ROOT_FOLDER_ID),
  ]);
  const openedIndex = opened ? shown.findIndex((i) => i.id === opened.id) : -1;
  // There may be thousands of records: by pages or, if enabled, as the list is scrolled to the end.
  // The record opened from the "Already saved" banner must be on screen.
  const { visible, footer, turnPage } = usePaging(shown, {
    resetKey: JSON.stringify([selectedFolder, recursive, query]),
    focusIndex: openedIndex,
  });
  const { selected, move } = useRowSelection(visible.map((i) => i.id));
  const [openSaved] = useState(() => singleFlight(restoreSaved));
  const [sendTrash] = useState(() => singleFlight((id: string) => trashSavedItem(id, Date.now())));
  const hotkeys: Hotkey[] = [
    ...selectionHotkeys(move),
    {
      keys: ['Enter'],
      shown: 'Enter',
      label: 'открыть',
      run: () => withSelected((i) => run(() => openSaved(i), 'Открыто.')),
    },
    { keys: ['Delete'], shown: 'Del', label: 'удалить', run: () => withSelected((i) => void trash(i)) },
    { keys: ['ArrowLeft'], shown: '← →', label: 'страницы', run: () => turnPage(-1) },
    { keys: ['ArrowRight'], shown: '→', label: 'вперёд', secondary: true, run: () => turnPage(1) },
  ];
  const { hint, help } = usePageHotkeys(hotkeys);
  const withSelected = (action: (item: SavedItem) => void) => {
    const item = visible.find((i) => i.id === selected);
    if (item) action(item);
  };

  async function run(action: () => Promise<void>, done: string) {
    try {
      await action();
      if (done) setStatus({ text: done, error: false });
    } catch (e) {
      setStatus({ text: `Ошибка: ${errorText(e)}`, error: true });
    }
    reload();
  }

  /** Editing record tabs: on screen at once, then in the database. `undefined` means the record was deleted with its last tab. */
  /** A loaded title goes on screen at once; the title loading feature has already written it to the database. */
  const applyTitle = useCallback((url: string, title: string) => {
    if (!title) return;
    setItems((list) =>
      list.map((i) =>
        i.window.tabs.some((t) => t.url === url)
          ? {
              ...i,
              window: {
                ...i.window,
                tabs: i.window.tabs.map((t) => (t.url === url && needsTitle(t) ? { ...t, title } : t)),
              },
            }
          : i,
      ),
    );
  }, []);

  const { checks, loadItem, recheck } = usePageChecks(access, applyTitle);
  const loader = useMemo<Loader>(
    () => ({ loadItem, loadIcons, checks, recheck }),
    [loadItem, loadIcons, checks, recheck],
  );

  async function edit(after: SavedItem) {
    setItems((list) => list.map((i) => (i.id === after.id ? after : i)));
    try {
      await addSaved(after);
    } catch (e) {
      setStatus({ text: `Ошибка: ${errorText(e)}`, error: true });
      reload();
    }
  }

  /** Removal goes to the trash without asking, and the notice offers to take it back (docs/extension/pages/trash.md). */
  async function trash(item: SavedItem) {
    await run(() => sendTrash(item.id), '');
    offerUndo('Запись в корзине', async () => {
      await restoreSavedItem(item.id);
      reload();
    });
  }

  async function trashTab(item: SavedItem, index: number) {
    const takesRecord = liveTabs(item).length <= 1;
    let undo: (() => Promise<void>) | null = null;
    await run(async () => {
      undo = await trashSavedTabAt(item.id, index, Date.now());
    }, '');
    if (undo)
      offerUndo(takesRecord ? 'Запись в корзине' : 'Вкладка в корзине', async () => {
        await undo?.();
        reload();
      });
  }

  return (
    // mb: -3 pulls the container bottom padding (py: 3) into the page so the panel sticks to the very bottom of the screen.
    // clip, not hidden: hidden would break the sticky panel.
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 250px) minmax(0, 1fr)', gap: 2 }}>
      <FolderSidebar
        key={opened ? JSON.stringify(opened) : ''}
        folders={folders}
        occupied={occupied}
        selectedId={selectedFolder}
        includesDescendants={recursive}
        onSelect={(id) => setSelection({ id, recursive: id === selectedFolder && !recursive })}
        onError={reportError}
        onMoved={reload}
      />
      <Stack spacing={2} sx={{ overflowX: 'clip', mb: -3 }}>
        {access === false && items.length > 0 && (
          <Alert
            severity="info"
            action={
              <AsyncButton color="inherit" size="small" onClick={requestAccess}>
                Разрешить
              </AsyncButton>
            }
          >
            Чтобы загружать с сайтов заголовки и значки вкладок, расширению нужен доступ к сайтам.
          </Alert>
        )}
        <TextField
          placeholder="Поиск по названию, заголовкам и адресам вкладок"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            htmlInput: { [SEARCH_FIELD_ATTRIBUTE]: true },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            },
          }}
        />
        {items.length === 0 && (
          <Alert severity="info">
            Сохранённых пока нет. Окно или группу можно сохранить и закрыть в popup расширения или на странице «Окна».
          </Alert>
        )}
        {items.length > 0 && shown.length === 0 && <Typography color="text.secondary">Ничего не найдено.</Typography>}
        <LoaderContext.Provider value={loader}>
          <SiteIconsContext.Provider value={icons}>
            <div>
              {visible.map((item) => (
                <Box
                  key={item.id}
                  sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', alignItems: 'start' }}
                >
                  <Tooltip title="Перетащить в папку">
                    <AsyncIconButton
                      aria-label="Перетащить в папку"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData(SAVED_ITEM_DRAG_TYPE, item.id);
                        event.dataTransfer.effectAllowed = 'move';
                      }}
                      sx={{ cursor: 'grab', mt: 0.5 }}
                    >
                      <DragIndicatorIcon fontSize="small" />
                    </AsyncIconButton>
                  </Tooltip>
                  <SavedAccordion
                    item={item}
                    opened={item.id === opened?.id}
                    selected={item.id === selected}
                    highlightUrl={item.id === opened?.id ? opened.tabUrl : undefined}
                    highlightIndex={item.id === opened?.id ? opened.occurrence : undefined}
                    onOpen={() => run(() => openSaved(item), 'Открыто.')}
                    onRemove={() => trash(item)}
                    onRemoveTab={(index) => trashTab(item, index)}
                    onEdit={(next) => edit(next)}
                  />
                </Box>
              ))}
            </div>
            {footer}
            {hint}
          </SiteIconsContext.Provider>
        </LoaderContext.Provider>

        {undoNotice}
        {help}
        <Snackbar open={status !== null} autoHideDuration={4000} onClose={() => setStatus(null)}>
          <Alert severity={status?.error ? 'error' : 'success'} variant="filled" onClose={() => setStatus(null)}>
            {status?.text}
          </Alert>
        </Snackbar>
      </Stack>
    </Box>
  );
}

/**
 * Record to expand and tab to highlight: `#saved/<id>/<tab address>`, the transition
 * from the "Already saved" banner.
 */
function useOpenedItem(): OpenedItem | undefined {
  const [id, setId] = useState(readOpenedItem);
  useEffect(() => {
    const onHash = () => setId(readOpenedItem());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return id;
}

type OpenedItem = { id: string; tabUrl?: string | undefined; occurrence?: number | undefined };

function readOpenedItem(): OpenedItem | undefined {
  const [section, id, tabUrl, occurrence] = location.hash.slice(1).split('?')[0]!.split('/');
  if (section !== 'saved' || !id) return undefined;
  return {
    id: decodeURIComponent(id),
    tabUrl: tabUrl ? decodeURIComponent(tabUrl) : undefined,
    occurrence: occurrence && /^\d+$/.test(occurrence) ? Number(occurrence) : undefined,
  };
}

function SavedAccordion({
  item,
  opened,
  selected,
  highlightIndex,
  highlightUrl,
  onOpen,
  onRemove,
  onEdit,
  onRemoveTab,
}: {
  item: SavedItem;
  opened: boolean;
  selected: boolean;
  highlightIndex?: number | undefined;
  highlightUrl?: string | undefined;
  onOpen: () => void;
  onRemove: () => void;
  onEdit: (next: SavedItem) => void;
  onRemoveTab: (index: number) => void;
}) {
  const group = item.kind === 'group' ? item.window.groups[0] : undefined;
  const [expanded, setExpanded] = useState(opened);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!opened) return;
    setExpanded(true);
    if (!highlightUrl) ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [opened, highlightUrl]);
  const highlightKey = highlightUrl ? pageKey(highlightUrl) : undefined;
  /** Places in `window.tabs` of the tabs on screen: those in the trash are hidden but keep their places. */
  const livePlaces = item.window.tabs.flatMap((t, i) => (isLiveTab(t) ? [i] : []));
  return (
    <Accordion
      ref={ref}
      variant="outlined"
      disableGutters
      expanded={expanded}
      onChange={(_, open) => setExpanded(open)}
      sx={{ ...(opened ? { borderColor: 'primary.main' } : {}), ...(selected ? SELECTED_ROW_SX : {}) }}
      {...{ [LIST_ITEM_ATTRIBUTE]: item.id }}
      slotProps={{ transition: { unmountOnExit: true } }}
    >
      {/* minWidth: 0 on the content, otherwise a long title stretches the row and shifts the icons. */}
      <AccordionSummary
        component="div"
        expandIcon={<ExpandMoreIcon />}
        sx={{ '& .MuiAccordionSummary-content': { minWidth: 0 } }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
          {/* Can be opened without expanding the record: the click does not reach the accordion header. */}
          <Tooltip title={hotkeyTitle('Открыть', 'Enter')}>
            <AsyncIconButton
              size="small"
              color="primary"
              onClick={(e) => {
                e.stopPropagation();
                return onOpen();
              }}
              onFocus={(e) => e.stopPropagation()}
            >
              <OpenInNewIcon fontSize="small" />
            </AsyncIconButton>
          </Tooltip>
          {item.kind === 'window' ? <WebAssetIcon color="action" /> : <GroupIcon item={item} color={group?.color} />}
          <Box sx={{ minWidth: 0, flex: 1 }}>
            {/* Without a name the first tab is shown in italics. */}
            <Typography noWrap sx={{ fontWeight: 500, fontStyle: item.title ? undefined : 'italic' }}>
              {savedTitle(item)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {item.kind === 'window' ? 'Окно' : 'Группа'} · {liveTabs(item).length} вкладок ·{' '}
              {formatDateTime(item.savedAt)}
            </Typography>
          </Box>
          {item.reason === 'auto' && <Chip size="small" label="автозакрытие" variant="outlined" />}
          {/* A record can be deleted without expanding it: the button is next to the arrow, the click does not expand the accordion. */}
          <Tooltip title={hotkeyTitle('Удалить', 'Del')}>
            <AsyncIconButton
              size="small"
              color="error"
              onClick={(e) => {
                e.stopPropagation();
                return onRemove();
              }}
              onFocus={(e) => e.stopPropagation()}
            >
              <DeleteOutlineIcon fontSize="small" />
            </AsyncIconButton>
          </Tooltip>
        </Stack>
      </AccordionSummary>
      <AccordionDetails sx={{ py: 0.5 }}>
        <ExpandedLoader item={item} />
        {/* Tabs have no id and an address may repeat: a tab is known by its place, from 1. */}
        <SortableList
          ids={livePlaces.map((i) => i + 1)}
          onMove={({ from, to }) => onEdit(moveSavedTab(item, livePlaces[from]!, livePlaces[to]!))}
        >
          <List dense disablePadding component="div">
            {item.window.tabs.map((t, i) => {
              if (!isLiveTab(t)) return null;
              const highlighted =
                highlightKey !== undefined &&
                pageKey(t.url) === highlightKey &&
                (highlightIndex === undefined || highlightIndex === i);
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: tabs have no id and an address may repeat; rows keep no state of their own
                <SortableItem key={`${i}-${t.url}`} id={i + 1}>
                  {(handle) => (
                    <ListItem
                      component="div"
                      // The tab arrived at from the banner is highlighted and scrolled to the middle of the screen.
                      ref={
                        highlighted
                          ? (el: HTMLDivElement | null) => el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                          : undefined
                      }
                      disableGutters
                      secondaryAction={
                        <Tooltip title="Удалить вкладку">
                          <AsyncIconButton edge="end" size="small" sx={{ p: 0.25 }} onClick={() => onRemoveTab(i)}>
                            <DeleteOutlineIcon fontSize="small" />
                          </AsyncIconButton>
                        </Tooltip>
                      }
                      sx={{ py: 0, pr: 5 }}
                    >
                      <Box sx={{ mr: 1 }}>
                        <DragHandle handle={handle} />
                      </Box>
                      {/* The whole row is a link: a click opens it in a new tab, the middle button in a background one. */}
                      <ListItemButton
                        component="a"
                        href={t.url}
                        target="_blank"
                        onClick={(event) => {
                          if (event.shiftKey || event.altKey) return;
                          event.preventDefault();
                          void openNextTab({ url: t.url, active: !event.ctrlKey && !event.metaKey });
                        }}
                        onAuxClick={(event) => {
                          if (event.button !== 1) return;
                          event.preventDefault();
                          void openNextTab({ url: t.url, active: false });
                        }}
                        rel="noreferrer"
                        dense
                        selected={highlighted}
                        sx={{ borderRadius: 1, py: 0 }}
                      >
                        <Box sx={{ mr: 1.5 }}>
                          <SiteIcon url={t.url} />
                        </Box>
                        <TabStatus url={t.url} />
                        <ListItemText
                          primary={t.title || t.url}
                          secondary={t.url}
                          sx={{ my: 0 }}
                          slotProps={{ primary: { noWrap: true, color: 'primary' }, secondary: { noWrap: true } }}
                        />
                      </ListItemButton>
                    </ListItem>
                  )}
                </SortableItem>
              );
            })}
          </List>
        </SortableList>
      </AccordionDetails>
    </Accordion>
  );
}

function GroupIcon({ item, color }: { item: SavedItem; color: string | undefined }) {
  const url = mostCommonHostUrl(item.window.tabs.map((t) => t.url));
  if (!url) return <FolderOutlinedIcon sx={{ color: color ? groupColor(color) : 'action.active' }} />;
  return (
    <Box sx={{ p: 0.25, borderBottom: 3, borderColor: color ? groupColor(color) : 'transparent' }}>
      <SiteIcon url={url} size={20} />
    </Box>
  );
}

function SiteIcon({ url, size }: { url: string; size?: number }) {
  const icons = useContext(SiteIconsContext);
  return <Favicon url={url} size={size} src={icons.get(hostOf(url))} />;
}

/** While a record is expanded (accordion details are mounted), its pages are checked and icons loaded. */
function ExpandedLoader({ item }: { item: SavedItem }) {
  const { loadItem, loadIcons } = useContext(LoaderContext);
  // The record re-renders when titles arrive; that does not restart the check.
  const itemRef = useRef(item);
  itemRef.current = item;
  // biome-ignore lint/correctness/useExhaustiveDependencies: restart only for another record, not on every title update.
  useEffect(() => loadItem(itemRef.current), [loadItem, item.id]);
  const urls = useMemo(() => item.window.tabs.map((t) => t.url), [item]);
  useEffect(() => loadIcons(urls), [loadIcons, urls]);
  return null;
}

/** Group icon is the icon of its most frequent site; the group color, if any, is a stripe below. */
function TabStatus({ url }: { url: string }) {
  const { checks, recheck } = useContext(LoaderContext);
  return <PageStatus check={checks.get(url)} onRecheck={() => recheck(url)} />;
}
