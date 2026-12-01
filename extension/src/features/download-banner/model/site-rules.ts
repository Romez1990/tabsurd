/** Check a user-added download banner domain or path (settings.md, section 6). */
export function downloadSiteMatches(url: string, rules: readonly string[]): boolean {
  const page = new URL(url);
  return rules.some((rule) => {
    const [host, ...path] = rule.toLowerCase().split('/');
    if (!host || (page.hostname !== host && !page.hostname.endsWith(`.${host}`))) return false;
    const pattern = path.join('/');
    if (!pattern) return true;
    const escaped = pattern
      .split('*')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*');
    return new RegExp(`^/${escaped}$`, 'i').test(page.pathname);
  });
}
