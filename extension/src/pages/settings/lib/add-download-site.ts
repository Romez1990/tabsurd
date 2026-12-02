import { isStandardDownloadSiteRule } from '@/entities/download';
import { getSettings, updateSettings } from '@/shared/config';

/** Validate a custom banner rule with Tidy Reel before saving it (settings.md, section 6). */
export async function addDownloadSite(rule: string, save: (write: () => Promise<void>) => Promise<void>) {
  if ((await getSettings()).downloadBannerSites.includes(rule)) return 'existing';
  if (await isStandardDownloadSiteRule(rule)) return 'standard';
  await save(async () => {
    const { downloadBannerSites } = await getSettings();
    if (!downloadBannerSites.includes(rule)) {
      await updateSettings({ downloadBannerSites: [...downloadBannerSites, rule] });
    }
  });
  return 'added';
}
