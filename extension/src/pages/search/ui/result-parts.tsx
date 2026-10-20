import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Tooltip from '@mui/material/Tooltip';
import { useState } from 'react';
import { browser } from '@/shared/browser';
import { displayPath } from '@/shared/lib';

/** What a row and a card of a video of the archive have in common (docs/extension/pages/search.md, section 3). */

/** The path under the title: a link, "Show in folder". */
export function FolderLink({ path, onShow }: { path: string; onShow: () => void }) {
  return (
    <Tooltip title="Показать в папке">
      <Link
        component="button"
        variant="body2"
        color="text.secondary"
        underline="hover"
        noWrap
        sx={{ display: 'block', maxWidth: '100%', textAlign: 'left' }}
        onClick={(e) => {
          e.stopPropagation();
          onShow();
        }}
      >
        {displayPath(path)}
      </Link>
    </Tooltip>
  );
}

/** "Ярлыков: N": plain text with an arrow, the list of the folders opens on a click; each path selects the shortcut. */
export function Shortcuts({ paths, onShow }: { paths: readonly string[]; onShow: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  if (paths.length === 0) return null;
  return (
    <>
      <ButtonBase
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        sx={{ color: 'text.secondary', typography: 'body2', borderRadius: 1 }}
      >
        Ярлыков: {paths.length}
        {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
      </ButtonBase>
      <Collapse in={open}>
        {paths.map((path) => (
          <Tooltip key={path} title="Показать в папке">
            <Link
              component="button"
              variant="body2"
              color="text.secondary"
              underline="hover"
              sx={{ display: 'block', maxWidth: '100%', pl: 2, textAlign: 'left' }}
              onClick={(e) => {
                e.stopPropagation();
                onShow(path);
              }}
            >
              {displayPath(path)}
            </Link>
          </Tooltip>
        ))}
      </Collapse>
    </>
  );
}

/** The page the video was downloaded from: a click opens it and goes there, the wheel opens it in the background. */
export function VideoPageButton({ url, overlay = false }: { url: string; overlay?: boolean }) {
  return (
    <Tooltip title="Открыть страницу видео">
      <IconButton
        size="small"
        aria-label="Открыть страницу видео"
        sx={
          overlay
            ? {
                position: 'absolute',
                top: 4,
                right: 4,
                zIndex: 1,
                color: 'common.white',
                bgcolor: 'rgba(0, 0, 0, 0.55)',
                '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.75)' },
              }
            : undefined
        }
        onClick={(e) => {
          e.stopPropagation();
          void browser.tabs.create({ url, active: true });
        }}
        onAuxClick={(e) => {
          e.stopPropagation();
          if (e.button === 1) void browser.tabs.create({ url, active: false });
        }}
      >
        <OpenInNewIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}
