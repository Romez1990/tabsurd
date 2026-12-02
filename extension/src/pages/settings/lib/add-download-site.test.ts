import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isStandardDownloadSiteRule } from '@/entities/download';
import { getSettings, updateSettings } from '@/shared/config';
import { addDownloadSite } from './add-download-site';

vi.mock('@/entities/download', () => ({ isStandardDownloadSiteRule: vi.fn() }));
vi.mock('@/shared/config', () => ({ getSettings: vi.fn(), updateSettings: vi.fn() }));

const save = (write: () => Promise<void>) => write();

describe('addDownloadSite', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getSettings).mockResolvedValue({ downloadBannerSites: ['example.com'] } as Awaited<
      ReturnType<typeof getSettings>
    >);
  });

  it('does not write a rule already provided by yt-dlp', async () => {
    vi.mocked(isStandardDownloadSiteRule).mockResolvedValue(true);
    await expect(addDownloadSite('youtube.com/shorts/*', save)).resolves.toBe('standard');
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('saves a custom path after a failed check is retried successfully', async () => {
    const rule = 'youtube.com/custom/*';
    vi.mocked(isStandardDownloadSiteRule).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(false);
    await expect(addDownloadSite(rule, save)).rejects.toThrow('Unavailable');
    expect(updateSettings).not.toHaveBeenCalled();
    await expect(addDownloadSite(rule, save)).resolves.toBe('added');
    expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ downloadBannerSites: ['example.com', rule] });
  });

  it('does not check or save an exact duplicate in the custom list', async () => {
    await expect(addDownloadSite('example.com', save)).resolves.toBe('existing');
    expect(isStandardDownloadSiteRule).not.toHaveBeenCalled();
    expect(updateSettings).not.toHaveBeenCalled();
  });
});
