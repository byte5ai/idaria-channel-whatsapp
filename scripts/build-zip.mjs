#!/usr/bin/env node
/**
 * build-zip.mjs — builds an uploadable WhatsApp-channel package.
 *
 * Unlike the agent boilerplate (which is tsc-only), a channel that depends on
 * a NON-host library (Baileys) must BUNDLE it into dist/plugin.js: the host
 * resolves a plugin's bare imports against ITS OWN node_modules, so anything
 * the host doesn't already ship must be inlined. We therefore esbuild-bundle
 * `src/plugin.ts` → `dist/plugin.js` (ESM), keeping only the host-provided
 * peers (`@idaria/*`, `express`) external.
 *
 * Steps:
 *   1) esbuild bundle  → dist/plugin.js  (Baileys + qrcode inlined)
 *   2) copy runtime artefacts into out/<id>-<version>-package/
 *   3) verify dist/plugin.js exists
 *   4) zip into out/<id>-<version>.zip
 *
 * Before bundling, the exact devDependency version of @idaria/plugin-api must
 * equal the lower bound of `compat.core` in manifest.yaml (ADR 0405): the
 * plugin compiles against the oldest host it promises to support.
 *
 * Run `npm run typecheck` separately for the tsc gate (the @idaria types come
 * from npm as exact devDependencies — `npm ci` is the whole setup).
 */

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '..');

function readJson(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}

const pkg = readJson(join(pkgRoot, 'package.json'));
if (!pkg.name || !pkg.version) {
  throw new Error('package.json: name + version required');
}
const manifestText = readFileSync(join(pkgRoot, 'manifest.yaml'), 'utf8');

// --- SDK version = compat.core floor (ADR 0405) ----------------------------
const sdkVersion = pkg.devDependencies?.['@idaria/plugin-api'];
if (!/^\d+\.\d+\.\d+$/.test(sdkVersion ?? '')) throw new Error(`package.json: devDependencies["@idaria/plugin-api"] must be an exact x.y.z version, got ${JSON.stringify(sdkVersion)}`);
const coreRange = manifestText.match(/^compat:\s*\n(?:[ \t]+.*\n)*?[ \t]+core:\s*["']?([^"'\n]+)/m)?.[1];
const floor = coreRange?.match(/^>=\s*(\d+)\.(\d+)(?:\.(\d+))?(?:\s|$)/);
if (!floor) throw new Error(`manifest.yaml: compat.core must start with ">=x.y.z", got ${JSON.stringify(coreRange)}`);
const floorVersion = `${floor[1]}.${floor[2]}.${floor[3] ?? '0'}`;
// Transition (owner decision 2026-12-07): npm carries plugin-api only from
// 1.120.0, so a floor below that cannot be matched yet. Then a difference only
// warns; once the floor is a version npm has, the two must be equal.
const FIRST_NPM_PLUGIN_API = '1.120.0';
const cmpSemver = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
if (floorVersion !== sdkVersion) {
  const message =
    `the build uses @idaria/plugin-api ${sdkVersion}, but compat.core promises hosts from ${floorVersion} ` +
    '(ADR 0405 §8: make them equal; raise both to use a newer API)';
  if (cmpSemver(floorVersion, FIRST_NPM_PLUGIN_API) >= 0) throw new Error(`SDK drift: ${message}`);
  console.warn(
    `warning: ${message}. The floor is below ${FIRST_NPM_PLUGIN_API}, the first version on npm, ` +
      'so this stays a warning until the floor is raised.',
  );
}

// --- 1) esbuild bundle ---------------------------------------------------
// ESM banner so bundled CJS deps (Baileys/protobufjs) can call require /
// __dirname / __filename inside the ESM output.
const ESM_BANNER = [
  "import { createRequire as ___createRequire } from 'node:module';",
  "import { fileURLToPath as ___fileURLToPath } from 'node:url';",
  "import { dirname as ___dirname } from 'node:path';",
  'const require = ___createRequire(import.meta.url);',
  'const __filename = ___fileURLToPath(import.meta.url);',
  'const __dirname = ___dirname(__filename);',
].join('\n');

console.log('▶ esbuild bundle');
await build({
  entryPoints: [join(pkgRoot, 'src/plugin.ts')],
  outfile: join(pkgRoot, 'dist/plugin.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'info',
  banner: { js: ESM_BANNER },
  external: [
    // Host-provided peers — must NOT be inlined (resolve from host node_modules).
    '@idaria/channel-sdk',
    '@idaria/plugin-api',
    'express',
    // Baileys optional deps we don't use (media transcode / link previews).
    // Kept external so the bundle stays lean; Baileys lazy-requires them in
    // try/catch, so an absent module is handled gracefully at runtime.
    'jimp',
    'sharp',
    'link-preview-js',
    'audio-decode',
  ],
});

// --- 2) verify entry -----------------------------------------------------
const entryRel = pkg.main ?? 'dist/plugin.js';
const entryAbs = join(pkgRoot, entryRel);
if (!existsSync(entryAbs) || !statSync(entryAbs).isFile()) {
  throw new Error(`entry not found after bundle: ${entryRel}`);
}

// --- 3) stage runtime artefacts -----------------------------------------
const safeName = pkg.name.replace(/^@/, '').replace(/\//g, '-');
const stageName = `${safeName}-${pkg.version}-package`;
const stageDir = join(pkgRoot, 'out', stageName);
rmSync(stageDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });

const INCLUDE = ['manifest.yaml', 'package.json', 'dist', 'assets', 'README.md', 'LICENSE', 'NOTICE'];
for (const entry of INCLUDE) {
  const src = join(pkgRoot, entry);
  if (!existsSync(src)) continue;
  cpSync(src, join(stageDir, entry), { recursive: true });
}

// --- 4) zip --------------------------------------------------------------
const zipPath = join(pkgRoot, 'out', `${safeName}-${pkg.version}.zip`);
rmSync(zipPath, { force: true });

const zipRes = spawnSync('zip', ['-r', '-q', zipPath, stageName], {
  cwd: join(pkgRoot, 'out'),
  stdio: 'inherit',
});
if (zipRes.status !== 0) {
  throw new Error('zip CLI failed — on Windows use 7z a or Compress-Archive');
}

console.log(`✓ built ${zipPath}`);
