import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useState } from 'react';
import { getSaved, isLiveTab, listSaved, savedItemPageUrl, trashSavedTabAt } from '@/entities/saved';
import { browser } from '@/shared/browser';
import { errorText, type Hotkey, hotkeyTitle, singleFlight } from '@/shared/lib';
import { openNextTab } from '@/shared/tab-opening';
import {
  AsyncButton,
  Favicon,
  LIST_ITEM_ATTRIBUTE,
  SELECTED_ROW_SX,
  selectionHotkeys,
  usePageHotkeys,
  usePaging,
  useRowSelection,
  useUndo,
  withPageSize,
} from '@/shared/ui';
import { type Copy, type Duplicate, findDuplicates, placeOf } from '../model/duplicates';

/** "Duplicates" (docs/extension/pages/duplicates.md): identical open and saved tabs. */
export function TabCopies() {
  const [sources, change] = useState(() => new URLSearchParams(location.hash.split('?')[1]));
  useEffect(() => {
    function restore() {
      const [path, query] = location.hash.split('?');
      if (path === '#duplicates/tabs' || path === '#duplicates') change(new URLSearchParams(query));
    }
    window.addEventListener('hashchange', restore);
    return () => window.removeEventListener('hashchange', restore);
  }, []);

  const live = sources.get('open') !== '0',
    saved = sources.get('saved') !== '0';
  function toggle(key: string, value: boolean) {
    const next = new URLSearchParams(sources);
    next.set(key, value ? '1' : '0');
    history.replaceState(history.state, '', withPageSize(`#duplicates/tabs?${next}`, location.hash));
    change(next);
  }
  const [duplicates, setDuplicates] = useState<Duplicate[] | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    let disposed = false;
    void loadDuplicates(live, saved)
      .then((rows) => {
        if (!disposed) setDuplicates(rows);
      })
      .catch((e: unknown) => setError(errorText(e)));
    return () => {
      disposed = true;
    };
  }, [live, saved]);
  useEffect(reload, [reload]);
  const { visible, footer, turnPage } = usePaging(duplicates ?? [], {});
  // The copies of the visible addresses are one list for the keys; the address of the chosen copy is open.
  const places = visible.flatMap((duplicate) => duplicate.copies.map((copy) => ({ duplicate, copy })));
  const { selected, move, clear } = useRowSelection(places.map(({ copy }) => copyKey(copy)));
  const selectedPlace = places.find(({ copy }) => copyKey(copy) === selected);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const hotkeys: Hotkey[] = [
    ...selectionHotkeys(move),
    {
      keys: ['Enter'],
      shown: 'Enter',
      label: 'перейти',
      run: () => selectedPlace && void goTo(selectedPlace.copy, false),
    },
    {
      keys: ['Delete'],
      shown: 'Del',
      label: 'закрыть или удалить из сохранённых',
      run: () => selectedPlace && void remove(selectedPlace.copy),
    },
    { keys: ['ArrowLeft'], shown: '← →', label: 'страницы', run: () => turnPage(-1) },
    { keys: ['ArrowRight'], shown: '→', label: 'вперёд', secondary: true, run: () => turnPage(1) },
  ];
  const { hint, help } = usePageHotkeys(hotkeys);
  const { offerUndo, undoNotice } = useUndo((e) => setError(errorText(e)));

  async function remove(copy: Copy) {
    try {
      const undo = await removeCopy(copy);
      if (undo)
        offerUndo('Вкладка в корзине', async () => {
          await undo();
          reload();
        });
    } catch (e) {
      setError(errorText(e));
    }
    reload();
  }

  if (duplicates === null) return <Typography color="text.secondary">Ищу одинаковые вкладки…</Typography>;
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={2}>
        <label>
          <input type="checkbox" checked={live} disabled={!saved} onChange={(e) => toggle('open', e.target.checked)} />
          Открытые
        </label>
        <label>
          <input type="checkbox" checked={saved} disabled={!live} onChange={(e) => toggle('saved', e.target.checked)} />
          Сохранённые
        </label>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      <Typography variant="body2" color="text.secondary">
        {duplicates.length ? `Адресов с копиями: ${duplicates.length}` : 'Одинаковых вкладок нет.'}
      </Typography>
      {visible.map((duplicate) => (
        <Accordion
          key={duplicate.key}
          disableGutters
          variant="outlined"
          expanded={opened.has(duplicate.key) || duplicate.key === selectedPlace?.duplicate.key}
          onChange={(_, open) => {
            if (!open) clear();
            setOpened(
              (keys) => new Set(open ? [...keys, duplicate.key] : [...keys].filter((k) => k !== duplicate.key)),
            );
          }}
        >
          <AccordionSummary>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
              <Favicon url={duplicate.copies[0]!.url} size={16} />
              <Typography noWrap sx={{ flex: 1 }} title={duplicate.copies[0]!.title}>
                {duplicate.copies[0]!.title || duplicate.copies[0]!.url}
              </Typography>
              <Chip size="small" label={`${duplicate.copies.length} раза`} />
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={0.5}>
              {duplicate.copies.map((copy) => (
                <Stack
                  key={copyKey(copy)}
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: 'center', ...(copyKey(copy) === selected ? SELECTED_ROW_SX : {}) }}
                  {...{ [LIST_ITEM_ATTRIBUTE]: copyKey(copy) }}
                >
                  <Typography variant="body2" sx={{ width: 260, flexShrink: 0 }} noWrap>
                    {placeOf(copy)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1 }} title={copy.url}>
                    {copy.url}
                  </Typography>
                  <AsyncButton
                    size="small"
                    onClick={() => goTo(copy, false)}
                    onAuxClick={(e) => e.button === 1 && void goTo(copy, true)}
                  >
                    Перейти
                  </AsyncButton>
                  <Tooltip title={hotkeyTitle(copy.kind === 'open' ? 'Закрыть' : 'Удалить из сохранённых', 'Del')}>
                    <AsyncButton size="small" color="warning" onClick={() => remove(copy)}>
                      {copy.kind === 'open' ? 'Закрыть' : 'Удалить из сохранённых'}
                    </AsyncButton>
                  </Tooltip>
                </Stack>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      ))}
      {footer}
      {hint}
      {undoNotice}
      {help}
    </Stack>
  );
}

async function loadDuplicates(live: boolean, saved: boolean): Promise<Duplicate[]> {
  const tabs = live ? await browser.tabs.query({}) : [];
  const open = tabs
    .filter((tab) => tab.id !== undefined && tab.url)
    .map((tab) => ({ id: tab.id!, windowId: tab.windowId, title: tab.title ?? '', url: tab.url! }));
  return findDuplicates(open, saved ? await listSaved() : []);
}

/** Closes an open tab or puts a saved one in the trash; returns how to take the saved one back. */
const removeCopy = singleFlight(async (copy: Copy): Promise<(() => Promise<void>) | null> => {
  if (copy.kind === 'open') {
    await browser.tabs.remove(copy.tabId);
    return null;
  }
  const item = await getSaved(copy.savedId);
  if (!item) return null;
  // The tab index may have shifted: the tab with the same address closest to the old place is removed.
  const index =
    item.window.tabs[copy.index]?.url === copy.url
      ? copy.index
      : item.window.tabs.findIndex((t) => isLiveTab(t) && t.url === copy.url);
  if (index < 0) return null;
  return trashSavedTabAt(item.id, index, Date.now());
});

const goTo = singleFlight(async (copy: Copy, background: boolean): Promise<void> => {
  if (copy.kind === 'open') {
    await browser.tabs.update(copy.tabId, { active: true });
    await browser.windows.update(copy.windowId, { focused: true });
  } else {
    await openNextTab({ url: savedItemPageUrl(copy.savedId, copy.url), active: !background });
  }
});

function copyKey(copy: Copy): string {
  return copy.kind === 'open' ? `o${copy.tabId}` : `s${copy.savedId}:${copy.index}`;
}
