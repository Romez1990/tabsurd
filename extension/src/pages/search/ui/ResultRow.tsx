import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { MAP_MIN_SECONDS, playFile, queueMenu, WatchMapBar } from '@/entities/watch';
import { errorText, formatDateTime } from '@/shared/lib';
import { Favicon, LIST_ITEM_ATTRIBUTE, SELECTED_ROW_SX, Thumbnail } from '@/shared/ui';
import { type Found, SOURCE_TITLES } from '../model/collect';
import { numbersLine } from '../model/numbers-line';
import { FolderLink, Shortcuts, VideoPageButton } from './result-parts';
import { useResultActions } from './use-result-actions';

/**
 * One result in the view «Строки» (docs/extension/pages/search.md, section 3): no text buttons, a click on the row acts
 * and the wheel does the same in the background where that makes sense. What is inside the row (the path, the page
 * icon, the shortcuts) does its own thing.
 */
export function ResultRow({
  found,
  selected,
  onMessage,
}: {
  found: Found;
  selected: boolean;
  onMessage: (text: string) => void;
}) {
  const { onClick, onAuxClick, show } = useResultActions(found, onMessage);
  const isArchive = found.source === 'archive';
  return (
    <Paper
      onContextMenu={(event) => {
        if (isArchive) queueMenu(event, found.fileId, found.queue);
      }}
      variant="outlined"
      sx={{ px: 1.5, py: 1, ...(selected ? SELECTED_ROW_SX : {}) }}
      {...{ [LIST_ITEM_ATTRIBUTE]: found.key }}
    >
      <Stack
        direction="row"
        spacing={1.5}
        onClick={onClick}
        onAuxClick={onAuxClick}
        sx={{ alignItems: 'center', cursor: 'pointer' }}
      >
        {isArchive ? <Thumbnail url={found.thumbnailUrl} /> : <Favicon url={found.url} size={16} />}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap title={found.title}>
            {found.title}
          </Typography>
          {isArchive ? (
            <FolderLink path={found.path} onShow={() => show()} />
          ) : (
            <Typography variant="body2" color="text.secondary" noWrap>
              {found.url}
              {found.source === 'saved' && found.group ? ` · ${found.group}` : ''}
            </Typography>
          )}
          {isArchive && numbersLine(found) && (
            <Typography variant="body2" color="text.secondary" noWrap>
              {numbersLine(found)}
            </Typography>
          )}
          {isArchive && found.videoId !== null && (found.lengthSeconds ?? 0) >= MAP_MIN_SECONDS && (
            <WatchMapBar
              videoId={found.videoId}
              lengthSeconds={found.lengthSeconds ?? 0}
              onPick={(seconds) =>
                void playFile(found.fileId, seconds, found.queue).catch((e: unknown) => onMessage(errorText(e)))
              }
            />
          )}
        </Box>
        <Chip size="small" label={SOURCE_TITLES[found.source]} />
        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          {found.date ? formatDateTime(found.date) : ''}
        </Typography>
        {isArchive && found.pageUrl && <VideoPageButton url={found.pageUrl} />}
      </Stack>
      {isArchive && <Shortcuts paths={found.shortcuts} onShow={show} />}
    </Paper>
  );
}
