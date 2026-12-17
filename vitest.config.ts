import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'schema', root: 'packages/schema', environment: 'node' } },
      { test: { name: 'runtime', root: 'packages/runtime', environment: 'happy-dom' } },
      { test: { name: 'renderer', root: 'packages/renderer', environment: 'node' } },
      { test: { name: 'bridge', root: 'packages/bridge-php', environment: 'node', testTimeout: 20_000 } },
      { test: { name: 'publisher', root: 'packages/publisher', environment: 'node', testTimeout: 20000 } },
      {
        test: {
          name: 'platform',
          root: 'apps/platform',
          environment: 'node',
          testTimeout: 20000,
          fileParallelism: false,
        },
      },
    ],
  },
});
