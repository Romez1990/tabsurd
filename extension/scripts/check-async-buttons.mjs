// Run from an isolated extension copy with TEMP_DIR and CHROME_PATH set.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { TEMP_DIR, CHROME_PATH } = process.env;
if (!TEMP_DIR || !CHROME_PATH) throw Error('Set TEMP_DIR and CHROME_PATH');
const dir = mkdtempSync(join(TEMP_DIR, 'buttons-'));
const require = createRequire(import.meta.url);
const vite = createRequire(require.resolve('vitest')).resolve('vite');
const { build } = await import(pathToFileURL(vite).href);
await build({
  configFile: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  resolve: { alias: [{ find: /^@\/.*$/, replacement: resolve('scripts/async-buttons-mocks.js') }] },
  build: {
    lib: { entry: 'scripts/async-buttons.jsx', name: 'Test', formats: ['iife'], fileName: () => 'test.js' },
    outDir: dir,
    emptyOutDir: false,
  },
});
const page = join(dir, 'index.html');
writeFileSync(page, '<meta charset="utf-8"><main></main><script src="test.js"></script>');
const html = execFileSync(
  CHROME_PATH,
  [
    '--headless=new',
    '--disable-background-networking',
    '--disable-sync',
    '--disable-extensions',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${join(dir, 'profile')}`,
    '--virtual-time-budget=9000',
    '--dump-dom',
    pathToFileURL(page).href,
  ],
  { encoding: 'utf8', timeout: 45000 },
);
if (!html.includes('>ASYNC_BUTTONS_OK<')) throw Error(html.slice(-800));
console.log('Passed folder switch, copy decisions and original resets in both queues');
