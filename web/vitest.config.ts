import { defineConfig } from 'vitest/config';

// Engine tests stay on node for speed. Component tests opt into jsdom via
// `// @vitest-environment jsdom` at the top of the file.
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    testTimeout: 20_000,
  },
});
