#!/usr/bin/env node
/**
 * Build pipeline for Prism.
 *
 *   node scripts/build.mjs           production build into dist/
 *   node scripts/build.mjs --watch   rebuild on change (load dist/ unpacked)
 *   node scripts/build.mjs --zip     build, then pack release/prism-<version>.zip
 *
 * Two bundles, both self-contained IIFEs (content scripts can't be ES modules):
 * the content script, which lazily evaluates the app only on pages it takes
 * over, and the toolbar popup. The stylesheet is bundled from src/styles.
 */
import { build, context } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const args = new Set(process.argv.slice(2));
const watch = args.has('--watch');
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

/** @type {import('esbuild').BuildOptions} */
const shared = {
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  legalComments: 'none',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
  define: { __VERSION__: JSON.stringify(pkg.version) },
  // Font URLs point at the extension itself and are resolved by Chrome.
  external: ['chrome-extension:*'],
};

const entries = [
  { entryPoints: { content: 'src/content/index.ts' } },
  { entryPoints: { popup: 'src/popup/popup.ts' } },
  { entryPoints: { prism: 'src/styles/index.css' } },
];

async function copyStatic() {
  await mkdir(dist, { recursive: true });
  const manifest = JSON.parse(await readFile(join(root, 'src/manifest.json'), 'utf8'));
  manifest.version = pkg.version;
  await writeFile(join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await cp(join(root, 'src/popup/popup.html'), join(dist, 'popup.html'));
  await cp(join(root, 'src/popup/popup.css'), join(dist, 'popup.css'));
  await cp(join(root, 'public'), dist, { recursive: true });
  // Bundled Preact and the fonts require their notices to travel with every copy.
  await cp(join(root, 'LICENSE'), join(dist, 'LICENSE.txt'));
  await cp(join(root, 'NOTICE'), join(dist, 'NOTICE.txt'));
}

async function listFiles(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const full = join(dir, name);
    if ((await stat(full)).isDirectory()) out.push(...(await listFiles(full)));
    else out.push(full);
  }
  return out;
}

async function packZip() {
  const files = (await listFiles(dist)).sort();
  const entriesForZip = await Promise.all(
    files.map(async (file) => ({
      // Forward slashes: a zip made on Windows must still unpack everywhere.
      name: relative(dist, file).split('\\').join('/'),
      data: await readFile(file),
    })),
  );
  await mkdir(join(root, 'release'), { recursive: true });
  const target = join(root, 'release', `prism-${pkg.version}.zip`);
  await writeFile(target, zip(entriesForZip));
  console.log(`packed ${relative(root, target)} (${entriesForZip.length} files)`);
}

if (existsSync(dist)) await rm(dist, { recursive: true, force: true });
await copyStatic();

if (watch) {
  for (const entry of entries) {
    const ctx = await context({ ...shared, ...entry, outdir: dist });
    await ctx.watch();
  }
  console.log('watching for changes. Load dist/ as an unpacked extension.');
} else {
  await Promise.all(entries.map((entry) => build({ ...shared, ...entry, outdir: dist })));
  if (args.has('--zip')) await packZip();
}
