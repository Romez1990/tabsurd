import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { build } from 'wxt';

const mode = process.argv[2];
if (mode !== 'development' && mode !== 'production') throw new Error('Choose development or production');

const targets = [
  'content-scripts/watch-tracker.js',
  'content-scripts/saved-banner-loader.js',
  'content-scripts/download-banner-loader.js',
  'saved-banner.html',
  'download-banner.html',
];
const tempRoot = await realpath(tmpdir());
const temporary = await mkdtemp(join(tempRoot, 'tabsurd-site-bundles-'));
const outDir = join(temporary, 'bundles');
const sources = new Map();

try {
  await build({
    mode,
    outDir,
    outDirTemplate: 'extension',
    vite: () => ({
      build: mode === 'development' ? { minify: false, sourcemap: 'inline' } : {},
      plugins: [
        {
          name: 'tabsurd-site-bundle-graph',
          generateBundle(_options, bundle) {
            for (const [file, output] of Object.entries(bundle)) {
              if (output.type !== 'chunk') continue;
              sources.set(file, {
                // Rolldown also lists modules whose entire contents were removed during tree shaking.
                modules: Object.keys(output.modules).filter((id) => output.modules[id].renderedLength > 0),
                imports: output.imports,
                dynamic: output.dynamicImports,
              });
            }
          },
        },
      ],
    }),
  });
  if (mode === 'production') {
    const folder = join(outDir, 'extension');
    const entries = await htmlScripts(folder, 'popup.html');
    const popup = graph(entries);
    const html = await readFile(join(folder, 'popup.html'), 'utf8');
    const forbidden = [
      '/node_modules/@dnd-kit/',
      '/src/entities/watch/',
      '/src/entities/queue/ui/QueueItem.tsx',
      '/src/entities/queue/ui/QueueMoveMenu.tsx',
      '/src/features/recompress-presets/ui/RecompressPresets.tsx',
    ];
    const modules = [...popup.files].flatMap((file) => sources.get(file).modules.map((id) => id.replaceAll('\\', '/')));
    const unexpected = forbidden.filter((part) => modules.some((id) => id.includes(part)));
    if (
      entries.length !== 1 ||
      popup.files.size !== 1 ||
      /<link\b[^>]*(?:modulepreload|as="script")/i.test(html) ||
      unexpected.length
    )
      throw new Error(`Popup loads ${popup.files.size} scripts. Unexpected modules: ${unexpected.join(', ')}`);
    const app = graph(await htmlScripts(folder, 'app.html'));
    if (popup.dynamic.size || popup.player || popup.router || [...popup.pages].join() !== 'popup')
      throw new Error(`Unexpected popup dependencies: ${[...popup.pages].join()}`);
    if (app.pages.size || app.dynamic.size !== 10) throw new Error(`Unexpected app routes: ${[...app.pages].join()}`);
    const pages = new Set();
    for (const file of app.dynamic) {
      const route = graph([file], app.files);
      if (route.dynamic.size || route.pages.size !== 1 || route.pages.has('popup'))
        throw new Error(`Unexpected dependencies of ${file}: ${[...route.pages].join()}`);
      for (const page of route.pages) pages.add(page);
    }
    if (pages.size !== app.dynamic.size) throw new Error('Duplicate route modules');
  }
  const result = {};
  for (const target of targets) {
    const folder = join(outDir, 'extension');
    const entry = target.endsWith('.html') ? await htmlScripts(folder, target) : [target];
    const scripts = new Set();
    function visit(file) {
      if (scripts.has(file)) return;
      const source = sources.get(file);
      if (!source) throw new Error(`Missing chunk graph for ${file} in ${target}`);
      scripts.add(file);
      for (const chunk of [...source.imports, ...source.dynamic]) visit(chunk);
    }
    for (const file of entry) visit(file);
    let bytes = 0;
    const forbidden = new Set();
    for (const file of scripts) {
      const code = await readFile(join(folder, file), 'utf8');
      bytes += Buffer.byteLength(code.replace(/^\/\/# sourceMappingURL=.*$/gm, '').trimEnd());
      for (const id of sources.get(file).modules) {
        const name = id
          .replaceAll('\\', '/')
          .match(/\/node_modules\/(react(?:-dom)?|dexie|@mui\/[^/]+|@dnd-kit\/[^/]+)(?:\/|$)/)?.[1];
        if (name) forbidden.add(name);
      }
    }
    result[target] = { bytes, forbidden: [...forbidden] };
  }
  console.log(`TABSURD_SITE_BUNDLES ${JSON.stringify(result)}`);
} finally {
  await removeTemporary();
}

async function removeTemporary() {
  const resolved = await realpath(temporary);
  if (dirname(resolved) !== tempRoot || !basename(resolved).startsWith('tabsurd-site-bundles-')) {
    throw new Error(`Unexpected bundle test directory: ${resolved}`);
  }
  await rm(resolved, { recursive: true, force: true });
}

async function htmlScripts(folder, name) {
  const html = await readFile(join(folder, name), 'utf8');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(([, src]) =>
    relative(folder, resolve(folder, src.replace(/^\//, '')))
      .split(sep)
      .join('/'),
  );
  if (!scripts.length) throw new Error(`No scripts found in ${name}`);
  return scripts;
}

function graph(entries, loaded = new Set()) {
  const pages = new Set();
  const dynamic = new Set();
  const files = new Set(entries);
  let player = false;
  let router = false;
  for (const file of files) {
    const source = sources.get(file);
    if (!source) throw new Error(`Missing chunk ${file}`);
    for (const child of source.imports) if (!loaded.has(child)) files.add(child);
    for (const child of source.dynamic) dynamic.add(child);
    for (const id of source.modules) {
      const path = id.replaceAll('\\', '/');
      const page = path.match(/\/src\/pages\/([^/]+)\//)?.[1];
      if (page) pages.add(page);
      if (path.includes('/src/widgets/player/')) player = true;
      if (path.endsWith('/src/app/router.tsx')) router = true;
    }
  }
  return { files, pages, dynamic, player, router };
}
