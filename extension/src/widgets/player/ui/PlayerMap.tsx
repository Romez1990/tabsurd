import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import { useRef, useState } from 'react';
import { formatPosition, type Moment, mapBars, type VideoCard, type WatchMap } from '@/entities/watch';
import { drawnMoments, nearMoment } from '../model/moments';

const HEIGHT = 48;

/**
 * The heat map of the expanded player (docs/extension/pages/player.md, section 3.1): the watch map with the line of
 * the position, the best moments as lines over it and the songs as stretches under it. A click within 16 px of a
 * moment goes exactly to the moment; hovering a moment makes its line thicker and lights it in the section too.
 */
export function PlayerMap({
  map,
  length,
  position,
  moments,
  songs,
  hovered,
  onHover,
  onSeek,
}: {
  map: WatchMap | null;
  length: number;
  position: number;
  moments: Moment[];
  songs: VideoCard['songs'];
  hovered: number | null;
  onHover: (seconds: number | null) => void;
  onSeek: (seconds: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<number | null>(null);
  const shown = drawnMoments(moments, length);
  const at = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || length <= 0) return { seconds: 0, moment: null };
    const seconds = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * length;
    return { seconds, moment: nearMoment(moments, seconds, length, rect.width) };
  };
  const bars = map ? mapBars(map) : [];
  const percent = (seconds: number) => `${(Math.min(seconds, length) / (length || 1)) * 100}%`;
  return (
    <Box>
      <Tooltip title={place === null ? '' : formatPosition(place)} followCursor placement="top">
        <Box
          ref={box}
          onMouseMove={(e) => {
            const { seconds, moment } = at(e.clientX);
            setPlace(moment ? moment.seconds : seconds);
            onHover(moment?.seconds ?? null);
          }}
          onMouseLeave={() => {
            setPlace(null);
            onHover(null);
          }}
          onClick={(e) => {
            const { seconds, moment } = at(e.clientX);
            onSeek(Math.round(moment ? moment.seconds : seconds));
          }}
          sx={{ position: 'relative', height: HEIGHT, bgcolor: 'action.hover', borderRadius: 0.5, cursor: 'pointer' }}
        >
          <svg width="100%" height={HEIGHT} viewBox={`0 0 ${bars.length || 1} 1`} preserveAspectRatio="none">
            <title>Тепловая карта</title>
            {bars.map((bar, index) => (
              <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: the places of the video are fixed
                key={index}
                x={index}
                y={1 - bar.height}
                width={1}
                height={bar.height}
                fill={bar.replayed ? '#e91e63' : '#90caf9'}
              />
            ))}
          </svg>
          {shown.map((moment) => (
            <Box
              key={moment.seconds}
              sx={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: percent(moment.seconds),
                width: hovered === moment.seconds ? 4 : 2,
                ml: hovered === moment.seconds ? '-2px' : '-1px',
                bgcolor: moment.invalid ? 'error.main' : hovered === moment.seconds ? 'warning.main' : 'warning.light',
              }}
            />
          ))}
          <Box
            sx={{ position: 'absolute', top: 0, bottom: 0, left: percent(position), width: 2, bgcolor: 'text.primary' }}
          />
        </Box>
      </Tooltip>
      {songs.length > 0 && (
        <Box sx={{ position: 'relative', height: 14, mt: 0.5 }}>
          {songs.map((song) => (
            <Tooltip key={`${song.start}:${song.song}`} title={song.song}>
              <Box
                onClick={() => onSeek(Math.round(song.start))}
                sx={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: percent(song.start),
                  width: `calc(${percent(song.end)} - ${percent(song.start)})`,
                  bgcolor: 'secondary.light',
                  borderRadius: 0.5,
                  cursor: 'pointer',
                }}
              />
            </Tooltip>
          ))}
        </Box>
      )}
    </Box>
  );
}
