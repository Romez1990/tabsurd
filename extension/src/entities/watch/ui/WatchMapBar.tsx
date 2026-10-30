import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { type WatchMap, watchMap } from '../api/watch';
import { formatPosition } from '../model/format';
import { mapBars } from '../model/map-bars';

/** A video gets a watch map from this length (tidy-reel/docs/Prime Time/watch_stats.md, section 3.5). */
export const MAP_MIN_SECONDS = 55;
const HEIGHT = 18;

/**
 * The watch map of a video under its title (docs/extension/pages/search.md, section 3): which places were watched
 * more, the places after a short seek back brighter. Loaded only once the row is on the screen. A click picks the
 * second of the place; what it opens is the caller's.
 */
export function WatchMapBar({
  videoId,
  lengthSeconds,
  onPick,
}: {
  videoId: number;
  lengthSeconds: number;
  onPick: (seconds: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  // undefined — not loaded yet; null — the video has no map (a short one).
  const [map, setMap] = useState<WatchMap | null | undefined>(undefined);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      // No map yet (the service is down, nothing watched): the bar stays empty.
      void watchMap(videoId)
        .then(setMap)
        .catch(() => undefined);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [videoId]);
  return <WatchMapStrip ref={box} map={map} lengthSeconds={lengthSeconds} onPick={onPick} />;
}

/**
 * The bar of a watch map the caller has: the player keeps it fresh while the video plays (player.md, section 3.1).
 * undefined — not come yet, an empty bar; null — no map, nothing is shown.
 */
export function WatchMapStrip({
  ref,
  map,
  lengthSeconds,
  onPick,
}: {
  ref?: Ref<HTMLDivElement>;
  map: WatchMap | null | undefined;
  lengthSeconds: number;
  onPick: (seconds: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  useImperativeHandle(ref, () => box.current as HTMLDivElement);
  const length = map?.length_seconds || lengthSeconds;
  const secondsAt = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return Math.round(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * length);
  };
  const bars = map ? mapBars(map) : [];
  if (map === null) return null;
  return (
    <Tooltip title={hover === null ? 'Карта просмотра' : formatPosition(hover)} placement="top" followCursor>
      <Box
        ref={box}
        onClick={(e) => {
          e.stopPropagation();
          onPick(secondsAt(e.clientX));
        }}
        onMouseMove={(e) => setHover(secondsAt(e.clientX))}
        onMouseLeave={() => setHover(null)}
        sx={{ height: HEIGHT, mt: 0.5, cursor: 'pointer', bgcolor: 'action.hover', borderRadius: 0.5 }}
      >
        <svg width="100%" height={HEIGHT} viewBox={`0 0 ${bars.length || 1} 1`} preserveAspectRatio="none">
          <title>Карта просмотра</title>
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
      </Box>
    </Tooltip>
  );
}
