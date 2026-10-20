import Box from '@mui/material/Box';
import { type ReactNode, useState } from 'react';

/**
 * The preview of a video, 96x54 (docs/extension/pages/videos.md, section 1); a gray square stays while there is no
 * picture. A new address starts again: the picture of the old one may have failed. `fluid` is the preview of a card of
 * the grid: the whole width of the card, 16:9; `children` lie over the picture, centred.
 */
export function Thumbnail({
  url,
  fluid = false,
  children,
}: {
  url: string | null | undefined;
  fluid?: boolean;
  children?: ReactNode;
}) {
  return (
    <Box
      sx={[
        { bgcolor: 'action.hover', borderRadius: 0.5, overflow: 'hidden', position: 'relative' },
        fluid ? { width: '100%', aspectRatio: '16 / 9' } : { width: 96, height: 54, flexShrink: 0 },
      ]}
    >
      {url && <Picture key={url} url={url} fluid={fluid} />}
      {children && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {children}
        </Box>
      )}
    </Box>
  );
}

function Picture({ url, fluid }: { url: string; fluid: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      src={url}
      alt=""
      {...(fluid ? {} : { width: 96, height: 54 })}
      loading="lazy"
      style={{
        display: 'block',
        objectFit: 'cover',
        visibility: failed ? 'hidden' : 'visible',
        ...(fluid ? { width: '100%', height: '100%' } : {}),
      }}
      onError={() => setFailed(true)}
    />
  );
}
