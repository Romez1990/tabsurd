import type { PageInfo } from './tracker';

/**
 * The address, title, channel and preview of the page (docs/extension/specification.md, section 3.4): the title
 * and the preview from the Open Graph tags, the channel from the usual author marks of video sites.
 */
export function readPageInfo(doc: Document): PageInfo {
  const channel = findChannelLink(doc);
  return {
    url: doc.location.href,
    title: meta(doc, 'og:title') ?? (doc.title.trim() || null),
    channelUrl: channel ? absolute(doc, channel.href) : null,
    channelTitle: channel?.title ?? null,
    thumbnailUrl: absolute(doc, meta(doc, 'og:image')),
  };
}

/** Where the channel of the video is linked from on the known video sites, then in the schema.org marks. */
const CHANNEL_LINKS = [
  'ytd-video-owner-renderer a[href*="/@"]', // YouTube
  'ytd-video-owner-renderer a[href*="/channel/"]',
  '[itemprop="author"] [itemprop="url"]',
  '[itemprop="author"] link[href]',
  'a[rel~="author"]',
  'link[rel~="author"]',
];

function findChannelLink(doc: Document): { href: string; title: string | null } | null {
  for (const selector of CHANNEL_LINKS) {
    const element = doc.querySelector(selector);
    const href = element?.getAttribute('href') ?? element?.getAttribute('content');
    if (!element || !href) continue;
    const name =
      doc.querySelector('[itemprop="author"] [itemprop="name"]')?.getAttribute('content') ??
      (element.textContent?.trim() || null);
    return { href, title: name };
  }
  return null;
}

function meta(doc: Document, property: string): string | null {
  const content = doc.querySelector(`meta[property="${property}"]`)?.getAttribute('content')?.trim();
  return content || null;
}

function absolute(doc: Document, href: string | null): string | null {
  if (!href) return null;
  try {
    return new URL(href, doc.location.href).href;
  } catch {
    return null; // A broken address in the page: there is nothing to tell.
  }
}
