import ImageOutlined from '@mui/icons-material/ImageOutlined';
import Box from '@mui/material/Box';
import { type ReactNode, useState } from 'react';
import { useThumbnailsHidden } from '@/shared/config';

/**
 * The preview of a video, 96x54 (docs/extension/pages/videos.md, section 1); a gray square stays while there is no
 * picture. A new address starts again: the picture of the old one may have failed. `fluid` is the preview of a card of
 * the grid: the whole width of the card, 16:9; `children` lie over the picture, centred. With «Скрывать превью» the
 * picture is not requested at all: the gray square carries an image icon.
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
  const isHidden = useThumbnailsHidden();
  return (
    <Box
      sx={[
        { bgcolor: 'action.hover', borderRadius: 0.5, overflow: 'hidden', position: 'relative' },
        fluid ? { width: '100%', aspectRatio: '16 / 9' } : { width: 96, height: 54, flexShrink: 0 },
      ]}
    >
      {url && !isHidden && <Picture key={url} url={url} fluid={fluid} />}
      {(children || (url && isHidden)) && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {children ?? <ImageOutlined sx={{ color: 'text.disabled' }} fontSize={fluid ? 'large' : 'medium'} />}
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
