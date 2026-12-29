import FolderOpenOutlined from '@mui/icons-material/FolderOpenOutlined';
import PauseCircleOutlined from '@mui/icons-material/PauseCircleOutlined';
import PlayCircleOutlined from '@mui/icons-material/PlayCircleOutlined';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Popover from '@mui/material/Popover';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import type { ItemAction } from '@/shared/api';
import { playQueueItem } from '@/shared/api';
import type { ListView } from '@/shared/config';
import { appendPlayback, hotkeyTitle } from '@/shared/lib';
import { openNextTab } from '@/shared/tab-opening';
import { AsyncButton, AsyncIconButton, LIST_ITEM_ATTRIBUTE, SELECTED_ROW_SX, Thumbnail } from '@/shared/ui';
import { queueColor } from '../model/colors';
import { progressText } from '../model/format';
import { AnnotationDialog, type AnnotationKind } from './AnnotationDialog';
import { MessageKindIcon, MessageLine, type QueueMessage } from './MessageLine';
import { useSelection } from './Queue';
import { MoveMenuItems, type QueueMove, QueueTrashButton } from './QueueMoveMenu';
import { queueRowSx } from './queue-row-sx';

/**
 * A video of the download queue and a file of the compression queue look and act the same (docs/extension/queues.md,
 * sections 1 and 8): the page turns its item into this, the rest is common.
 */
export interface QueueItemView {
  queue?: 'downloads' | 'recompress';
  id: number;
  title: string;
  /** The second line of a row: the error, or where the file is. */
  subtitle: string;
  isError: boolean;
  thumbnailUrl: string | null | undefined;
  /** The state of the service: it sets the colour. */
  state: string;
  /** The state in words: the chip of a row. */
  stateLabel: string;
  stateTone: 'default' | 'primary' | 'success' | 'error' | 'warning';
  /** The short line under a card: «Скачивается 43%», «Ждёт», «Ошибка: …». */
  caption: string;
  /** 0–1: the bar behind the item. */
  progress: number | null;
  /** The estimates and the date, each its own text. */
  times: string[];
  messages: QueueMessage[];
  /** The item can be paused, resumed or cancelled: it waits, is paused or is at work. */
  isLive: boolean;
  isPaused: boolean;
  /** Explorer can open the item or its destination folder. */
  canShowInFolder: boolean;
  /** `show-original` shows the kept original instead of the result. */
  showAction: 'show' | 'show-original';
  /** An item with an error or a cancelled one can be retried; cancelled records stay in the queue history. */
  canRetry: boolean;
  canCancel: boolean;
  cancelLabel?: string;
  /** The page of the video, if there is an address. */
  pageUrl: string | null;
  /** A click on the item does this (a ready video plays), if anything. */
  open?: (() => void) | undefined;
}

export interface QueueItemProps {
  item: QueueItemView;
  view: ListView;
  /** The item a click on a counter has scrolled to. */
  target: boolean;
  /** The item the keys act on (docs/extension/hotkeys.md, section 2). */
  selected?: boolean | undefined;
  /** How the keys of the page are written in the hints of the buttons: `P` for pause, `R` for retry. */
  keys?: { pause: string; retry: string } | undefined;
  onAction: (action: ItemAction) => void;
  onRead: (messageId: number) => void;
  /** Buttons of the decision of the item: in a row next to the state, in a card inside the message window. */
  decisions?: ReactNode | undefined;
  /** Buttons of the case of one message. */
  messageActions?: ((message: QueueMessage) => ReactNode) | undefined;
  /** The handle ⋮⋮ (docs/extension/queues.md, section 9): on the left of a row, in the corner of a card. */
  handle?: ReactNode | undefined;
  /** «Вниз списка» and «Вверх списка» in the menu. */
  move?: QueueMove | undefined;
}

/** One item of a queue in the view «Строки» or «Сетка», with the menu on the right button. */
export function QueueItem(props: QueueItemProps) {
  const { item } = props;
  const selected = useSelection()?.selection.jobs.includes(item.id);
  const percent = usePercent(item);
  const display = {
    ...item,
    stateLabel: item.stateLabel + percent,
    caption: item.caption.replace(/ [0-9]+%$/, '') + percent,
  };

  const [annotation, setAnnotation] = useState<AnnotationKind | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  return (
    <Box
      data-q-job={item.id}
      id={`queue-item-${item.id}`}
      sx={
        selected
          ? { outline: '2px solid', outlineColor: 'primary.main', bgcolor: 'action.selected' }
          : props.selected
            ? SELECTED_ROW_SX
            : undefined
      }
      onContextMenu={(event) => {
        event.preventDefault();
        setMenu({ x: event.clientX, y: event.clientY });
      }}
      {...{ [LIST_ITEM_ATTRIBUTE]: `queue-${item.id}` }}
    >
      {props.view === 'grid' ? <QueueCard {...props} item={display} /> : <QueueRow {...props} item={display} />}
      {annotation && item.queue && (
        <AnnotationDialog
          key={item.id}
          kind={annotation}
          queue={item.queue}
          jobId={item.id}
          onClose={() => setAnnotation(null)}
        />
      )}
      <QueueItemMenu
        annotate={setAnnotation}
        item={item}
        position={menu}
        move={props.move}
        onClose={() => setMenu(null)}
        onAction={props.onAction}
      />
    </Box>
  );
}

/** The items of a group: a column of rows or a grid of cards of the width the panel sets. */
export function QueueItems({ view, cardSize, children }: { view: ListView; cardSize: number; children: ReactNode }) {
  if (view === 'rows') return <>{children}</>;
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize}px, 1fr))` }}>
      {children}
    </Box>
  );
}

function QueueRow({ item, target, keys, onAction, onRead, decisions, messageActions, handle, move }: QueueItemProps) {
  const play = item.open;
  return (
    <Box
      sx={[
        { py: 0.5, pl: 1, mt: 0.5, bgcolor: target ? 'action.selected' : undefined },
        // Downloading and compressing share one bar, each from zero (docs/extension/queues.md, section 7).
        queueRowSx(queueColor(item.state), item.progress),
      ]}
    >
      {/* A click on the row of a ready video plays it; the buttons inside do their own thing. */}
      <Stack
        direction="row"
        spacing={1}
        onClick={play}
        sx={{ alignItems: 'center', cursor: play ? 'pointer' : undefined }}
      >
        {handle}
        <Thumbnail url={item.thumbnailUrl} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap title={item.title}>
            {item.title}
          </Typography>
          <Typography variant="body2" color={item.isError ? 'error' : 'text.secondary'} noWrap title={item.subtitle}>
            {item.subtitle}
          </Typography>
        </Box>
        {item.times.map((time) => (
          <Typography key={time} variant="body2" color="text.secondary">
            {time}
          </Typography>
        ))}
        <Chip size="small" color={item.stateTone} label={item.stateLabel} />
        <Stack direction="row" onClick={(e) => e.stopPropagation()} sx={{ alignItems: 'center' }}>
          {move?.trash && <QueueTrashButton onTrash={move.trash} />}
          {item.isLive && (
            <Tooltip title={withKey(item.isPaused ? 'Продолжить' : 'Пауза', keys?.pause)}>
              <AsyncIconButton
                size="small"
                aria-label={item.isPaused ? 'Продолжить' : 'Пауза'}
                onClick={() => onAction(item.isPaused ? 'resume' : 'pause')}
              >
                {item.isPaused ? <PlayCircleOutlined fontSize="small" /> : <PauseCircleOutlined fontSize="small" />}
              </AsyncIconButton>
            </Tooltip>
          )}
          {item.canShowInFolder && (
            <Tooltip title="Показать в папке">
              <AsyncIconButton size="small" aria-label="Показать в папке" onClick={() => onAction(item.showAction)}>
                <FolderOpenOutlined fontSize="small" />
              </AsyncIconButton>
            </Tooltip>
          )}
        </Stack>
        <Stack direction="row" onClick={(e) => e.stopPropagation()} sx={{ alignItems: 'center' }}>
          {decisions}
          {item.canRetry && (
            <Tooltip title={withKey('Повторить', keys?.retry)}>
              <AsyncButton size="small" onClick={() => onAction('retry')}>
                Повторить
              </AsyncButton>
            </Tooltip>
          )}
        </Stack>
      </Stack>
      {item.messages.map((m) => (
        <MessageLine key={m.id} message={m} onRead={() => onRead(m.id)}>
          {messageActions?.(m)}
        </MessageLine>
      ))}
    </Box>
  );
}

function QueueCard({ item, target, onAction, onRead, decisions, messageActions, handle, move }: QueueItemProps) {
  return (
    <Box
      onClick={item.open}
      sx={[
        {
          border: 1,
          borderColor: 'divider',
          overflow: 'hidden',
          minWidth: 0,
          cursor: item.open ? 'pointer' : undefined,
          bgcolor: target ? 'action.selected' : undefined,
        },
        queueRowSx(queueColor(item.state), item.progress),
      ]}
    >
      <Box sx={{ position: 'relative' }}>
        <Thumbnail url={item.thumbnailUrl} fluid />
        {handle && (
          <Box sx={{ position: 'absolute', top: 4, left: 4, bgcolor: 'background.paper', borderRadius: 1 }}>
            {handle}
          </Box>
        )}
        {move?.trash && (
          <Box sx={{ position: 'absolute', bottom: 4, right: 4, bgcolor: 'background.paper', borderRadius: 1 }}>
            <QueueTrashButton onTrash={move.trash} />
          </Box>
        )}
        <MessageBadge
          messages={item.messages}
          onRead={onRead}
          decisions={decisions}
          messageActions={messageActions}
          onAction={onAction}
        />
      </Box>
      <Box sx={{ px: 1, py: 0.5, minWidth: 0 }}>
        <Typography noWrap title={item.title}>
          {item.title}
        </Typography>
        <Typography variant="body2" color={item.isError ? 'error' : 'text.secondary'} noWrap title={item.caption}>
          {item.caption}
        </Typography>
      </Box>
    </Box>
  );
}

/**
 * The corner of the preview of a card: the sign of the most important message that is not read or decided yet
 * (docs/extension/queues.md, section 8). A click opens a window with the texts and the buttons of the decision.
 */
function MessageBadge({
  messages,
  onRead,
  decisions,
  messageActions,
  onAction,
}: Pick<QueueItemProps, 'decisions' | 'messageActions' | 'onAction'> & {
  messages: QueueMessage[];
  onRead: (messageId: number) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = messages.filter((m) => !m.done);
  const main = open.find((m) => m.kind === 'decision') ?? open.find((m) => m.kind === 'error') ?? open[0];
  if (!main) return null;
  return (
    <>
      <IconButton
        size="small"
        aria-label="Сообщения"
        onClick={(event) => {
          event.stopPropagation();
          setAnchor(event.currentTarget);
        }}
        sx={{
          position: 'absolute',
          top: 4,
          right: 4,
          bgcolor: 'background.paper',
          '&:hover': { bgcolor: 'background.paper' },
        }}
      >
        <MessageKindIcon kind={main.kind} />
      </IconButton>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        onClick={(event) => event.stopPropagation()}
      >
        <Stack spacing={1} sx={{ p: 1.5, maxWidth: 480 }}>
          {open.map((m) => (
            <Box key={m.id}>
              <MessageLine message={m} onRead={() => onRead(m.id)} wrap>
                {messageActions?.(m)}
              </MessageLine>
            </Box>
          ))}
          {decisions && <Stack direction="row">{decisions}</Stack>}
          {open.some((m) => m.kind === 'error') && (
            <Stack direction="row">
              <AsyncButton size="small" onClick={() => onAction('retry')}>
                Повторить
              </AsyncButton>
            </Stack>
          )}
        </Stack>
      </Popover>
    </>
  );
}

/** The menu on the right button, one in both views and both queues (docs/extension/queues.md, section 8). */
function QueueItemMenu({
  annotate,
  item,
  position,
  move,
  onClose,
  onAction,
}: {
  item: QueueItemView;
  annotate: (kind: AnnotationKind) => void;
  position: { x: number; y: number } | null;
  move: QueueMove | undefined;
  onClose: () => void;
  onAction: (action: ItemAction) => void;
}) {
  const selection = useSelection();
  const batchMenu = selection && move?.id;
  const multiple = batchMenu && selection.batch('jobs', batchMenu).length > 1;
  const act = (action: ItemAction) => () => {
    onClose();
    onAction(action);
  };
  return (
    <Menu
      open={position !== null}
      onClose={onClose}
      anchorReference="anchorPosition"
      {...(position ? { anchorPosition: { top: position.y, left: position.x } } : {})}
      slotProps={{ root: { onContextMenu: (event: MouseEvent) => event.preventDefault() } }}
    >
      {!multiple && item.queue && item.open && (
        <MenuItem
          onClick={() => {
            onClose();
            appendPlayback(() => playQueueItem(item.queue!, item.id, 'compressed', true));
          }}
        >
          Добавить в очередь воспроизведения
        </MenuItem>
      )}
      {!multiple && item.queue && item.state === 'original_waiting' && (
        <MenuItem
          onClick={() => {
            onClose();
            appendPlayback(() => playQueueItem(item.queue!, item.id, 'original', true));
          }}
        >
          Добавить оригинал в очередь воспроизведения
        </MenuItem>
      )}
      {!multiple &&
        item.queue &&
        (item.isLive || item.state === 'original_waiting' || item.state === 'decision_waiting') &&
        (['Добавить ярлык', 'Добавить Hot-момент'] as const).map((kind) => (
          <MenuItem
            key={kind}
            onClick={() => {
              onClose();
              annotate(kind);
            }}
          >
            {kind}
          </MenuItem>
        ))}
      {item.isLive && !batchMenu && (
        <MenuItem onClick={act(item.isPaused ? 'resume' : 'pause')}>
          <ListItemIcon>
            {item.isPaused ? <PlayCircleOutlined fontSize="small" /> : <PauseCircleOutlined fontSize="small" />}
          </ListItemIcon>
          {item.isPaused ? 'Продолжить' : 'Пауза'}
        </MenuItem>
      )}
      <MenuItem disabled={!item.canShowInFolder} onClick={act(item.showAction)}>
        <ListItemIcon>
          <FolderOpenOutlined fontSize="small" />
        </ListItemIcon>
        Показать в папке
      </MenuItem>
      {!multiple && item.canCancel && <MenuItem onClick={act('cancel')}>{item.cancelLabel ?? 'Отменить'}</MenuItem>}
      {item.pageUrl && (
        <MenuItem
          onClick={() => {
            onClose();
            void openNextTab({ url: item.pageUrl as string });
          }}
        >
          Открыть страницу видео
        </MenuItem>
      )}
      {!multiple && item.canRetry && <Divider />}
      {!multiple && item.canRetry && <MenuItem onClick={act('retry')}>Повторить</MenuItem>}
      {move && <Divider />}
      {move && <MoveMenuItems move={move} onClose={onClose} />}
    </Menu>
  );
}

function withKey(title: string, key: string | undefined): string {
  return key ? hotkeyTitle(title, key) : title;
}

function usePercent(item: QueueItemView) {
  const [speed, setSpeed] = useState(0);
  const prev = useRef({ state: '', time: 0, value: 0 });
  const { progress, state } = item;
  useEffect(() => {
    const now = performance.now();
    const old = prev.current;
    const value = progress ?? 0;
    if (old.state !== state || value < old.value) {
      setSpeed(0);
    } else if (now - old.time >= 750) {
      setSpeed(((value - old.value) * 100000) / (now - old.time));
    } else return;
    prev.current = { state, time: now, value };
  }, [progress, state]);
  return progress != null && ['running', 'compressing', 'downloading'].includes(state)
    ? ` ${progressText(progress, speed)}`
    : '';
}
