import { describe, expect, it } from 'vitest';
import { pageMatchKey } from './page-matches';
import { downloadSiteMatches } from './site-rules';

describe('pageMatchKey', () => {
  it('ignores tracking parameters and fragments and preserves video identity', () => {
    const base = 'https://www.youtube.com/watch?v=first';
    expect(pageMatchKey(`${base}&utm_source=feed#t=10`)).toBe(pageMatchKey(base));
    expect(pageMatchKey('https://www.youtube.com/watch?v=second')).not.toBe(pageMatchKey(base));
  });
});

describe('downloadSiteMatches', () => {
  it('checks domains, subdomains and custom paths without matching neighboring domains', () => {
    expect(downloadSiteMatches('https://www.example.com/video/1?query=2', ['example.com/video/*'])).toBe(true);
    expect(downloadSiteMatches('https://example.com/search', ['example.com/video/*'])).toBe(false);
    expect(downloadSiteMatches('https://fooexample.com/video/1', ['example.com'])).toBe(false);
  });
});
