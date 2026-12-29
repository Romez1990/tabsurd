import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { queueMenu } from '@/entities/watch';
import { formatDateTime } from '@/shared/lib';
import { Favicon, LIST_ITEM_ATTRIBUTE, SELECTED_ROW_SX, Thumbnail } from '@/shared/ui';
import { type Found, SOURCE_TITLES } from '../model/collect';
import { numbersLine } from '../model/numbers-line';
import { FolderLink, Shortcuts, VideoPageButton } from './result-parts';
import { useResultActions } from './use-result-actions';

/** The size of the site icon on the card of a tab: big on the gray place of the preview. */
const BIG_ICON = 48;

/**
 * One result in the view «Сетка» (docs/extension/pages/search.md, section 3): the preview 16:9, under it the title and
 * the line with the path or the address. The source and the date are in the hint of the card. A click and the wheel
 * act as on a row; what is inside the card does its own thing.
 */
export function ResultCard({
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
  const when = found.date ? ` · ${formatDateTime(found.date)}` : '';
  return (
    <Paper
      onContextMenu={(event) => {
        if (isArchive) queueMenu(event, found.fileId, found.queue);
      }}
      variant="outlined"
      title={`${SOURCE_TITLES[found.source]}${when}`}
      onClick={onClick}
      onAuxClick={onAuxClick}
      sx={{ cursor: 'pointer', overflow: 'hidden', minWidth: 0, ...(selected ? SELECTED_ROW_SX : {}) }}
      {...{ [LIST_ITEM_ATTRIBUTE]: found.key }}
    >
      <Box sx={{ position: 'relative' }}>
        {isArchive ? (
          <Thumbnail url={found.thumbnailUrl} fluid />
        ) : (
          <Thumbnail url={null} fluid>
            <Favicon url={found.url} size={BIG_ICON} />
          </Thumbnail>
        )}
        {isArchive && found.pageUrl && <VideoPageButton url={found.pageUrl} overlay />}
      </Box>
      <Box sx={{ px: 1, py: 0.5, minWidth: 0 }}>
        <Typography noWrap title={found.title}>
          {found.title}
        </Typography>
        {isArchive ? (
          <>
            <FolderLink path={found.path} onShow={() => show()} />
            {numbersLine(found) && (
              <Typography variant="body2" color="text.secondary" noWrap>
                {numbersLine(found)}
              </Typography>
            )}
            <Shortcuts paths={found.shortcuts} onShow={show} />
          </>
        ) : (
          <Typography variant="body2" color="text.secondary" noWrap>
            {found.url}
            {found.source === 'saved' && found.group ? ` · ${found.group}` : ''}
          </Typography>
        )}
      </Box>
    </Paper>
  );
}
