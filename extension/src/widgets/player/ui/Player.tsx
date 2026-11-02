import CloseIcon from '@mui/icons-material/Close';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import TabIcon from '@mui/icons-material/Tab';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactNode, useState } from 'react';
import { seekPlayer, showFile, stepPlayer, WatchMapStrip } from '@/entities/watch';
import { seekTab, showTab, useTabOpen } from '@/features/watch-tracking';
import { serviceOrigin } from '@/shared/api';
import { useSettings } from '@/shared/config';
import { errorText } from '@/shared/lib';
import { Thumbnail } from '@/shared/ui';
import { usePlayerClosed } from '../model/closed';
import { usePlayerPanel } from '../model/panel';
import { type Playing, usePlaying } from '../model/playing';
import { usePlayingMap } from '../model/watch-map';
import { type PlayerControl, StepButtons } from './controls';
import { PlayerPanel } from './PlayerPanel';

/** The width of the mini player (docs/extension/pages/player.md, section 2). */
const MINI_WIDTH = 340;

/**
 * The player in the bottom right corner of every extension page (docs/extension/pages/player.md, sections 1 and 2);
 * it stays after the playback ends and changes only with a new video; its cross hides it until a playback starts. Only in a profile connected to Tidy Reel.
 * A click expands it into the panel beside the page; the panel is remembered.
 */
export function Player() {
  const settings = useSettings();
  if (!settings?.localServiceKey) return null;
  return <ConnectedPlayer port={settings.localServicePort} />;
}

function ConnectedPlayer({ port }: { port: number }) {
  const { playing, live } = usePlaying();
  const [isClosed, close] = usePlayerClosed(live);
  // One subscription for both views: the map follows the watching (docs/extension/pages/player.md, section 3.1).
  const map = usePlayingMap(playing?.videoId ?? null);
  const [panel, setPanel] = usePlayerPanel();
  const isTabOpen = useTabOpen(playing?.tabId ?? null, playing?.url ?? null);
  const [error, setError] = useState('');
  if (!playing || isClosed) return null;
  const report = (e: unknown) => setError(errorText(e));
  const control: PlayerControl = {
    canSeek: playing.source === 'vlc' || isTabOpen,
    seek: (seconds) => void seek(playing, seconds, isTabOpen).catch(report),
    step: (direction) => void stepPlayer(direction).catch(report),
  };
  // The preview of VLC comes without the host (a signed address of the service, local_service.md, 7.2.1).
  const preview = playing.preview?.startsWith('/') ? `${serviceOrigin(port)}${playing.preview}` : playing.preview;
  if (panel.isExpanded)
    return (
      <PlayerPanel
        playing={playing}
        map={map}
        preview={preview}
        control={control}
        width={panel.width}
        onResize={(width) => setPanel({ width })}
        onCollapse={() => setPanel({ isExpanded: false })}
        onClose={close}
      />
    );
  return (
    <Paper
      elevation={6}
      onClick={() => setPanel({ isExpanded: true })}
      sx={{ position: 'fixed', right: 16, bottom: 72, width: MINI_WIDTH, p: 1, zIndex: 1200, cursor: 'pointer' }}
    >
      <Thumbnail url={preview} fluid />
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.5 }}>
        <Typography variant="body2" noWrap title={playing.title} sx={{ flex: 1, minWidth: 0 }}>
          {playing.title}
        </Typography>
        <StopClick>
          {playing.source === 'vlc' && <StepButtons playing={playing} onStep={control.step} />}
          <PlaceButton playing={playing} isTabOpen={isTabOpen} onError={report} />
          <Tooltip title="Закрыть">
            <IconButton size="small" aria-label="Закрыть" onClick={close}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </StopClick>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={playing.length ? Math.min(100, (playing.position / playing.length) * 100) : 0}
        sx={{ mt: 0.5 }}
      />
      {playing.videoId !== null && (
        <StopClick sx={{ pointerEvents: control.canSeek ? undefined : 'none' }}>
          <WatchMapStrip map={map} lengthSeconds={playing.length} onPick={control.seek} />
        </StopClick>
      )}
      {error && (
        <Typography variant="caption" color="error">
          {error}
        </Typography>
      )}
    </Paper>
  );
}

/** VLC goes there; a video of a tab is moved in its open tab (docs/extension/technologies.md, section 2.7). */
async function seek(playing: Playing, seconds: number, isTabOpen: boolean): Promise<void> {
  if (playing.source === 'vlc') await seekPlayer(seconds);
  else if (isTabOpen && playing.tabId !== null) await seekTab(playing.tabId, seconds);
}

/** The controls inside the card do not expand it. */
function StopClick({ children, sx }: { children: ReactNode; sx?: object }) {
  return (
    <Box onClick={(e) => e.stopPropagation()} sx={{ display: 'flex', alignItems: 'center', ...sx }}>
      {children}
    </Box>
  );
}

/** «Показать в папке» for a file of the archive, «Перейти к вкладке» while the tab is open; else nothing. */
function PlaceButton({
  playing,
  isTabOpen,
  onError,
}: {
  playing: Playing;
  isTabOpen: boolean;
  onError: (e: unknown) => void;
}) {
  const { fileId, tabId } = playing;
  if (fileId !== null)
    return (
      <Tooltip title="Показать в папке">
        <IconButton size="small" onClick={() => void showFile(fileId).catch(onError)}>
          <FolderOpenIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    );
  if (playing.source === 'browser' && isTabOpen && tabId !== null)
    return (
      <Tooltip title="Перейти к вкладке">
        <IconButton size="small" onClick={() => void showTab(tabId).catch(onError)}>
          <TabIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    );
  return null;
}
