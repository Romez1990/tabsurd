import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { seekPlayer, stepPlayer, WatchMapBar } from '@/entities/watch';
import { openPageAt } from '@/features/watch-tracking';
import { serviceOrigin } from '@/shared/api';
import { useSettings } from '@/shared/config';
import { errorText } from '@/shared/lib';
import { Thumbnail } from '@/shared/ui';
import { type Playing, usePlaying } from '../model/playing';
import { PlayerPanel } from './PlayerPanel';

/**
 * The player in the bottom right corner of every extension page (docs/extension/pages/player.md, sections 1 and 2);
 * it stays after the playback ends and changes only with a new video. Only in a profile connected to Tidy Reel.
 * A click expands it.
 */
export function Player() {
  const settings = useSettings();
  if (!settings?.localServiceKey) return null;
  return <ConnectedPlayer port={settings.localServicePort} />;
}

function ConnectedPlayer({ port }: { port: number }) {
  const playing = usePlaying();
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');
  if (!playing) return null;
  // The preview of VLC comes without the host (a signed address of the service, local_service.md, 7.2.1).
  const preview = playing.preview?.startsWith('/') ? `${serviceOrigin(port)}${playing.preview}` : playing.preview;
  return (
    <>
      <Paper
        elevation={6}
        onClick={() => setExpanded(true)}
        sx={{ position: 'fixed', right: 16, bottom: 72, width: 340, p: 1, zIndex: 1200, cursor: 'pointer' }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Thumbnail url={preview} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" noWrap title={playing.title}>
              {playing.title}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {playing.source === 'vlc' ? 'VLC' : 'Браузер'}
            </Typography>
          </Box>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={playing.length ? Math.min(100, (playing.position / playing.length) * 100) : 0}
          sx={{ mt: 1 }}
        />
        {playing.videoId !== null && (
          <WatchMapBar
            videoId={playing.videoId}
            lengthSeconds={playing.length}
            onPick={(seconds) => pick(playing, seconds, setError)}
          />
        )}
        {/* A new snapshot brings the buttons back: the queue may have changed. */}
        <QueueButtons key={JSON.stringify(playing.queue)} playing={playing} onError={setError} />
        {error && (
          <Typography variant="caption" color="error">
            {error}
          </Typography>
        )}
      </Paper>
      {expanded && <PlayerPanel playing={playing} onClose={() => setExpanded(false)} />}
    </>
  );
}

/** A click on the map: VLC goes there; a video of a tab opens its page at the second, like in the search. */
function pick(playing: Playing, seconds: number, onError: (text: string) => void) {
  const report = (e: unknown) => onError(errorText(e));
  if (playing.source === 'browser' && playing.url) void openPageAt(playing.url, seconds).catch(report);
  else void seekPlayer(seconds).catch(report);
}

/** «Назад» and «Дальше»: only by the snapshot, only for VLC started from a list (section 2). */
function QueueButtons({ playing, onError }: { playing: Playing; onError: (text: string) => void }) {
  const [gone, setGone] = useState(false);
  const queue = playing.source === 'vlc' && !gone ? playing.queue : null;
  if (!queue || (!queue.has_previous && !queue.has_next)) return null;
  const step = (direction: 'next' | 'previous') =>
    void stepPlayer(direction)
      .then((moved) => moved || setGone(true))
      .catch((e: unknown) => onError(errorText(e)));
  return (
    <Stack direction="row" spacing={1} onClick={(e) => e.stopPropagation()} sx={{ mt: 0.5 }}>
      {queue.has_previous && (
        <Button size="small" onClick={() => step('previous')}>
          Назад
        </Button>
      )}
      {queue.has_next && (
        <Button size="small" onClick={() => step('next')}>
          Дальше
        </Button>
      )}
    </Stack>
  );
}
