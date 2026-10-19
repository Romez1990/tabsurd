import Box from '@mui/material/Box';
import { useState } from 'react';

/**
 * The preview of a video, 96x54 (docs/extension/pages/videos.md, section 1); a gray square stays while there is no
 * picture. A new address starts again: the picture of the old one may have failed.
 */
export function Thumbnail({ url }: { url: string | null | undefined }) {
  return (
    <Box sx={{ width: 96, height: 54, flexShrink: 0, bgcolor: 'action.hover', borderRadius: 0.5, overflow: 'hidden' }}>
      {url && <Picture key={url} url={url} />}
    </Box>
  );
}

function Picture({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      src={url}
      alt=""
      width={96}
      height={54}
      loading="lazy"
      style={{ display: 'block', objectFit: 'cover', visibility: failed ? 'hidden' : 'visible' }}
      onError={() => setFailed(true)}
    />
  );
}
