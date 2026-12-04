import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('../../../', import.meta.url));

// Bytes of executable JS, including imported chunks. Development matches WXT's
// unminified settings and omits the inline source map from the measurement.
const limits = {
  development: {
    'content-scripts/watch-tracker.js': 22000,
    'content-scripts/saved-banner-loader.js': 16000,
    'content-scripts/download-banner-loader.js': 16000,
    'saved-banner.html': 7000,
    'download-banner.html': 28000,
  },
  production: {
    'content-scripts/watch-tracker.js': 8500,
    'content-scripts/saved-banner-loader.js': 6000,
    'content-scripts/download-banner-loader.js': 6000,
    'saved-banner.html': 4000,
    'download-banner.html': 14000,
  },
};

it.each(['development', 'production'] as const)(
  'keeps the site bundles lightweight in %s',
  async (mode) => {
    const env = { ...process.env };
    // Vite must choose the mode for the child build, independently of Vitest.
    delete env.NODE_ENV;
    const { stdout } = await run(process.execPath, ['scripts/inspect-site-bundles.mjs', mode], { cwd, env });
    const result = stdout.match(/TABSURD_SITE_BUNDLES ([^\r\n]+)/);
    if (!result?.[1]) throw new Error(`No site bundle measurements from WXT: ${stdout.slice(-500)}`);
    const bundles = JSON.parse(result[1]) as Record<string, { bytes: number; forbidden: string[] }>;
    for (const [file, limit] of Object.entries(limits[mode])) {
      const bundle = bundles[file];
      expect(bundle, file).toBeDefined();
      expect(bundle?.bytes, file).toBeGreaterThan(0);
      expect(bundle?.bytes, file).toBeLessThanOrEqual(limit);
      expect(bundle?.forbidden, file).toEqual([]);
    }
  },
  60_000,
);
