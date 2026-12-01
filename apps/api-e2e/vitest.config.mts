import path from 'node:path';

import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/api-e2e',
  plugins: [swc.vite()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      '@core': path.resolve(import.meta.dirname, '../api/src/core'),
      '@modules': path.resolve(import.meta.dirname, '../api/src/modules'),
      '@api': path.resolve(import.meta.dirname, '../api/src'),
    },
  },
  test: {
    name: 'api-e2e',
    watch: false,
    globals: true,
    environment: 'node',
    env: {
      DATABASE_URL: process.env['DATABASE_URL'] ?? 'postgresql://kajet:pass@localhost:5432/kajet',
      REDIS_URL: process.env['REDIS_URL'] ?? 'redis://localhost:6379',
    },
    include: ['src/**/*.spec.ts'],
    setupFiles: ['../api/test/setup-vitest.ts'],
    clearMocks: true,
    fileParallelism: false,
    passWithNoTests: true,
    reporters: ['default'],
  },
}));
