import CloseIcon from '@mui/icons-material/Close';
import QueueMusicIcon from '@mui/icons-material/QueueMusic';
import TabIcon from '@mui/icons-material/Tab';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { type Playing, playerRemoval, queueEvents, type RemovalPlan, seekPlayer, stepPlayer } from '@/entities/watch';
import { seekTab, showTab, useTabOpen } from '@/features/watch-tracking';
import { serviceOrigin } from '@/shared/api';
import { useSettings } from '@/shared/config';
import { errorText } from '@/shared/lib';
import { AsyncIconButton, Thumbnail } from '@/shared/ui';
import { usePlayerPanel } from '../model/panel';
import { usePlaying } from '../model/playing';
import type { PlayerControl } from './controls';
import { PlayerPanel } from './PlayerPanel';
import { QueueHost } from './QueueView';
import { RemovalDialog } from './RemovalDialog';

const MINI_WIDTH = 340;

/** The shared player on the extension pages (player.md, sections 1–3). */
export function Player() {
  const settings = useSettings();
  if (!settings?.localServiceKey) return null;
  return <ConnectedPlayer port={settings.localServicePort} />;
}

function ConnectedPlayer({ port }: { port: number }) {
  const [panel, setPanel] = usePlayerPanel();
  const { shared, position, send } = usePlaying();
  const video = shared?.video;
  const isTabOpen = useTabOpen(video?.tabId ?? null, video?.url ?? null);
  const [removal, setRemoval] = useState<{ id: number; plan: RemovalPlan } | null>(null);
  const [error, setError] = useState('');
  return (
    <QueueHost
      hidden={!shared || shared.closed}
      width={panel.width}
      onResize={(width) => setPanel({ width })}
      controls={null}
    >
      {renderPlayer()}
      {removal && (
        <RemovalDialog
          fileId={removal.id}
          initial={removal.plan}
          onClose={() => setRemoval(null)}
          onDone={() => {
            setRemoval(null);
            if (video?.videoId != null) send({ refresh: video.videoId, previewChanged: true });
          }}
        />
      )}
    </QueueHost>
  );
  function renderPlayer() {
    if (!shared || shared.closed) return null;
    const close = () => send({ close: shared.video.key });
    const card = typeof shared.card === 'object' ? shared.card.data : null;
    const image = card?.video.thumbnail_url ?? shared.video.preview;
    const preview = image?.startsWith('/')
      ? serviceOrigin(port) + image + (shared.previewRevision ? `&revision=${shared.previewRevision}` : '')
      : image;
    if (panel.isExpanded) {
      const live = position?.key === shared.video.key ? position : null;
      const playing: Playing = {
        ...shared.video,
        position: live?.position ?? 0,
        length: live?.length ?? 0,
        queue: live?.queue ?? null,
        loop: live?.loop ?? false,
        hasNext: live?.hasNext ?? false,
        hasPrevious: live?.hasPrevious ?? false,
      };
      const report = (e: unknown) => setError(errorText(e));
      const control: PlayerControl = {
        canSeek: playing.source === 'vlc' || isTabOpen,
        seek: (seconds) => {
          if (playing.source === 'vlc') void seekPlayer(seconds).catch(report);
          else if (isTabOpen && playing.tabId !== null) void seekTab(playing.tabId, seconds).catch(report);
        },
        step: (direction) => stepPlayer(direction).catch(report),
      };
      const tabId = isTabOpen ? playing.tabId : null;
      return (
        <PlayerPanel
          key={playing.key}
          playing={playing}
          cardLoad={shared.card}
          map={live?.map}
          preview={preview}
          error={error}
          onRemove={async (id) => {
            try {
              setError('');
              setRemoval({ id, plan: await playerRemoval(id) });
            } catch (e) {
              report(e);
            }
          }}
          control={control}
          width={panel.width}
          tabButton={
            tabId !== null && (
              <Tooltip title="Перейти к вкладке">
                <AsyncIconButton aria-label="Перейти к вкладке" onClick={() => showTab(tabId).catch(report)}>
                  <TabIcon />
                </AsyncIconButton>
              </Tooltip>
            )
          }
          reload={(previewChanged = false) => {
            if (playing.videoId !== null) send({ refresh: playing.videoId, previewChanged });
          }}
          onResize={(width) => setPanel({ width })}
          onCollapse={() => setPanel({ isExpanded: false })}
          onClose={close}
        />
      );
    }
    return (
      <Paper
        elevation={6}
        onClick={() => setPanel({ isExpanded: true })}
        sx={{ position: 'fixed', right: 16, bottom: 72, width: MINI_WIDTH, p: 1, zIndex: 1200, cursor: 'pointer' }}
      >
        <Thumbnail url={preview} fluid />
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.5 }}>
          <Typography variant="body2" noWrap title={card?.title ?? shared.video.title} sx={{ flex: 1, minWidth: 0 }}>
            {card?.title ?? shared.video.title}
          </Typography>
          <IconButton
            aria-label="Очередь воспроизведения"
            onClick={(event) => {
              event.stopPropagation();
              queueEvents.dispatchEvent(new Event('show'));
            }}
          >
            <QueueMusicIcon />
          </IconButton>
          <Tooltip title="Закрыть">
            <IconButton
              size="small"
              aria-label="Закрыть"
              onClick={(event) => {
                event.stopPropagation();
                close();
              }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Paper>
    );
  }
}
