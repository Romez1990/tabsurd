import Box from '@mui/material/Box';

/** The preview of a video, 96x54 (docs/extension/pages/videos.md, section 1); a gray square stays while there is no picture. */
export function Cover({ url }: { url: string | null | undefined }) {
  return (
    <Box sx={{ width: 96, height: 54, flexShrink: 0, bgcolor: 'action.hover', borderRadius: 0.5, overflow: 'hidden' }}>
      {url && (
        <img
          src={url}
          alt=""
          width={96}
          height={54}
          loading="lazy"
          style={{ display: 'block', objectFit: 'cover' }}
          onError={(e) => {
            e.currentTarget.style.visibility = 'hidden';
          }}
        />
      )}
    </Box>
  );
}
