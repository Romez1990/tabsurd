import GridViewOutlined from '@mui/icons-material/GridViewOutlined';
import ViewListOutlined from '@mui/icons-material/ViewListOutlined';
import ZoomInOutlined from '@mui/icons-material/ZoomInOutlined';
import ZoomOutOutlined from '@mui/icons-material/ZoomOutOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Pagination from '@mui/material/Pagination';
import PaginationItem from '@mui/material/PaginationItem';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import { useLayoutEffect, useRef, useState } from 'react';
import { CARD_SIZE_MAX, CARD_SIZE_MIN, CARD_SIZE_STEP, type ListView } from '@/shared/config';
import type { ListPrefs } from './use-list-prefs';

/** The attribute that lets the panel find the first item on screen and keep it there when the view changes. */
export const LIST_ITEM_ATTRIBUTE = 'data-list-item';

export interface ListPanelProps {
  pageSize: number;
  /** Items in the list in all. */
  total: number;
  /** Items on screen now, for «Показано N из M». */
  shown: number;
  page: number;
  onPage: (page: number, started: number) => void;
  prefs: ListPrefs;
  /** The list has the «Строки» / «Сетка» switch and the size slider: lists of videos do, «Дубликаты» do not. */
  views?: boolean | undefined;
}

/**
 * The panel at the bottom of every list (docs/extension/specification.md, section 2): the pages or «Показано N из M»
 * on the left, the view and the size of cards on the right. It sticks to the bottom of the window and is always there.
 */
export function ListPanel({ pageSize, total, shown, page, onPage, prefs, views = false }: ListPanelProps) {
  const keep = useScrollAnchor();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const paged = total > pageSize;
  if (!paged && !views) return null;
  const current = Math.min(page, pages);
  const goTo = (next: number, started: number) => {
    onPage(next, started);
    window.scrollTo({ top: 0 });
  };
  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{
        py: 0.5,
        px: 1,
        alignItems: 'center',
        flexWrap: 'wrap',
        rowGap: 0.5,
        position: 'sticky',
        bottom: 0,
        zIndex: 1,
        bgcolor: 'background.paper',
        borderTop: 1,
        borderColor: 'divider',
      }}
    >
      {paged && (
        <>
          {prefs.scroll ? (
            <Box sx={{ color: 'text.secondary', fontSize: '0.875rem' }}>
              Показано {shown} из {total}
            </Box>
          ) : (
            <Pagination
              count={pages}
              page={current}
              onChange={(event, next) => goTo(next, event.timeStamp)}
              color="primary"
              size="small"
              renderItem={(item) =>
                item.type === 'start-ellipsis' || item.type === 'end-ellipsis' ? (
                  <PageJump pages={pages} onJump={goTo} />
                ) : (
                  <PaginationItem {...item} />
                )
              }
            />
          )}
          <Button size="small" variant="outlined" onClick={() => prefs.setScroll(!prefs.scroll)}>
            {prefs.scroll ? 'По страницам' : 'Листать прокруткой'}
          </Button>
        </>
      )}
      <Box sx={{ flex: 1 }} />
      {views && <ViewControls prefs={prefs} keep={keep} />}
    </Stack>
  );
}

/** «Строки» / «Сетка» and, in the grid, the size of the cards. */
function ViewControls({ prefs, keep }: { prefs: ListPrefs; keep: (change: () => void) => void }) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
      {prefs.view === 'grid' && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: 200 }}>
          <Tooltip title="Мельче">
            <ZoomOutOutlined fontSize="small" color="action" />
          </Tooltip>
          <Slider
            size="small"
            aria-label="Размер карточек"
            min={CARD_SIZE_MIN}
            max={CARD_SIZE_MAX}
            step={CARD_SIZE_STEP}
            value={prefs.cardSize}
            onChange={(_, size) => keep(() => prefs.setCardSize(size, false))}
            onChangeCommitted={(_, size) => prefs.setCardSize(size)}
          />
          <Tooltip title="Крупнее">
            <ZoomInOutlined fontSize="small" color="action" />
          </Tooltip>
        </Stack>
      )}
      <ToggleButtonGroup
        size="small"
        exclusive
        value={prefs.view}
        onChange={(_, next: ListView | null) => next && keep(() => prefs.setView(next))}
      >
        <ToggleButton value="rows" aria-label="Строки">
          <Tooltip title="Строки">
            <ViewListOutlined fontSize="small" />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value="grid" aria-label="Сетка">
          <Tooltip title="Сетка">
            <GridViewOutlined fontSize="small" />
          </Tooltip>
        </ToggleButton>
      </ToggleButtonGroup>
    </Stack>
  );
}

/**
 * A change of the view or of the size must not move the list (docs/extension/specification.md, section 2): the first
 * item on screen stays where it was. `keep(change)` notes that item, makes the change, and after the list is drawn the
 * panel scrolls by the shift of the item.
 */
function useScrollAnchor(): (change: () => void) => void {
  const saved = useRef<{ key: string; top: number } | null>(null);
  useLayoutEffect(() => {
    const anchor = saved.current;
    saved.current = null;
    if (!anchor) return;
    const item = itemsOnPage().find((element) => element.getAttribute(LIST_ITEM_ATTRIBUTE) === anchor.key);
    if (item) window.scrollBy(0, item.getBoundingClientRect().top - anchor.top);
  });
  return (change) => {
    const first = itemsOnPage().find((element) => element.getBoundingClientRect().bottom > 0);
    saved.current = first
      ? { key: first.getAttribute(LIST_ITEM_ATTRIBUTE) ?? '', top: first.getBoundingClientRect().top }
      : null;
    change();
  };
}

function itemsOnPage(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`[${LIST_ITEM_ATTRIBUTE}]`)];
}

/** Ellipsis in the page switcher: a click turns it into a field, a page number and Enter navigate. */
function PageJump({ pages, onJump }: { pages: number; onJump: (page: number, started: number) => void }) {
  const [editing, setEditing] = useState(false);
  if (!editing) {
    return (
      <Tooltip title="Перейти к странице">
        <Button
          size="small"
          onClick={() => setEditing(true)}
          sx={{ minWidth: 26, height: 26, px: 0.5, color: 'text.primary' }}
        >
          …
        </Button>
      </Tooltip>
    );
  }
  return (
    <TextField
      autoFocus
      size="small"
      placeholder={`1–${pages}`}
      onBlur={() => setEditing(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setEditing(false);
        if (e.key !== 'Enter') return;
        const page = Number((e.target as HTMLInputElement).value);
        if (Number.isInteger(page) && page >= 1 && page <= pages) onJump(page, e.timeStamp);
        setEditing(false);
      }}
      slotProps={{
        htmlInput: { inputMode: 'numeric', 'aria-label': 'Номер страницы', style: { textAlign: 'center' } },
      }}
      sx={{ width: 64, mx: 0.5, '& input': { py: 0.25 } }}
    />
  );
}
