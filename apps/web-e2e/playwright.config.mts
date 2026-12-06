import { resolve } from 'node:path';

import { getReadyUrl, workspaceRoot } from '@nx/devkit';
import { nxE2EPreset } from '@nx/playwright/preset';
import { defineConfig, devices } from '@playwright/test';

import { resolveE2EDatabaseUrl } from '../../scripts/ensure-e2e-db.mjs';

const isCI = !!process.env['CI'];
const e2ePort = Number(process.env['E2E_PORT'] ?? (isCI ? 4200 : 4201));
const baseURL = process.env['BASE_URL'] ?? getReadyUrl(`http://localhost:${e2ePort}`);
const e2eDatabaseUrl = resolveE2EDatabaseUrl();
process.env['E2E_DATABASE_URL'] = e2eDatabaseUrl;

export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, { testDir: './src' }),
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL,
    serviceWorkers: 'block',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/start-e2e-server.mjs',
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120 * 1000,
    cwd: workspaceRoot,
    env: {
      NODE_ENV: 'test',
      KAJET_EDITION: 'self-hosted',
      PORT: String(e2ePort),
      DATABASE_URL: e2eDatabaseUrl,
      REDIS_URL: process.env['REDIS_URL'] ?? 'redis://localhost:6379',
      JWT_SECRET: process.env['JWT_SECRET'] ?? 'kajet-e2e-jwt-secret-at-least-32-chars',
      FRONTEND_URL: baseURL,
      WEB_DIST_PATH: resolve(workspaceRoot, 'dist/apps/web/browser'),
      SWAGGER_ENABLED: 'false',
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
