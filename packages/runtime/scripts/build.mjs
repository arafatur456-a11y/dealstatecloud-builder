// Bundles the runtime into dist/dsb.js (one minified IIFE, loaded with `defer` on every page).
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Browsers from 2021 on (Safari 15, Chrome 90, Firefox 90): covers current mobile devices. */
export const BUILD_OPTIONS = {
  entryPoints: ['src/main.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
  legalComments: 'none',
};

/** The runtime package folder (esbuild's working directory). */
export function packageDir(from = fileURLToPath(import.meta.url)) {
  return join(dirname(from), '..');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const absWorkingDir = packageDir();
  await build({ ...BUILD_OPTIONS, absWorkingDir, outfile: join(absWorkingDir, 'dist/dsb.js') });
  console.log('built dist/dsb.js');
}
