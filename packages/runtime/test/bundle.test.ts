import { build } from 'esbuild';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS build script
import { BUILD_OPTIONS } from '../scripts/build.mjs';

describe('dsb.js bundle', () => {
  it('stays within the 25 KB gzipped budget (docs/ARCHITECTURE.md §4)', async () => {
    const result = await build({ ...BUILD_OPTIONS, absWorkingDir: join(import.meta.dirname, '..'), write: false });
    const gzipped = gzipSync(result.outputFiles![0]!.contents).length;
    expect(gzipped).toBeLessThan(25 * 1024);
  });
});
