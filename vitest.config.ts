import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'schema', root: 'packages/schema', environment: 'node' } },
      { test: { name: 'runtime', root: 'packages/runtime', environment: 'happy-dom' } },
      { test: { name: 'renderer', root: 'packages/renderer', environment: 'node' } },
      { test: { name: 'publisher', root: 'packages/publisher', environment: 'node' } },
    ],
  },
});
