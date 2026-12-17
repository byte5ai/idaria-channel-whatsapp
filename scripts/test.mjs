#!/usr/bin/env node
/**
 * test.mjs — run the TypeScript test suite with zero extra dependencies.
 *
 * Node's built-in runner (`node:test`) + assert drive the tests; esbuild (an
 * existing dev dependency) bundles each `tests/*.test.ts` into `.test-build/`
 * first. The `@idaria/*` SDK packages are provided by the idaria host at
 * runtime; for the tests they come from npm as exact devDependencies (ADR 0405
 * in byte5ai/idaria) and are bundled from node_modules, so no kernel checkout is
 * needed.
 *
 * Baileys stays external (installed from npm).
 */

import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '..');
const testsDir = join(pkgRoot, 'tests');
const outDir = join(pkgRoot, '.test-build');

const entryPoints = readdirSync(testsDir)
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => join(testsDir, f));
if (entryPoints.length === 0) {
  console.error('no tests found in tests/');
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
console.log(`▶ transpiling ${entryPoints.length} test file(s)`);
await build({
  entryPoints,
  outdir: outDir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outExtension: { '.js': '.mjs' },
  external: ['@whiskeysockets/baileys', '@hapi/boom', 'qrcode', 'express'],
  logLevel: 'warning',
});

const files = readdirSync(outDir).filter((f) => f.endsWith('.test.mjs')).map((f) => join(outDir, f));
const run = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], { stdio: 'inherit', cwd: pkgRoot });
rmSync(outDir, { recursive: true, force: true });
process.exit(run.status ?? 1);
