import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['core/**/*.test.ts', 'hub/**/*.test.ts', 'apps/*/src/**/*.test.ts'],
    environment: 'node',
  },
});
