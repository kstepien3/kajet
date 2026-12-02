import { getReadyUrl, workspaceRoot } from '@nx/devkit';
import { nxE2EPreset } from '@nx/playwright/preset';
import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env['CI'];
const e2ePort = Number(process.env['E2E_PORT'] ?? 4200);
const baseURL = process.env['BASE_URL'] ?? getReadyUrl(`http://localhost:${e2ePort}`);

export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, { testDir: './src' }),
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL,
    serviceWorkers: 'block',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: isCI
      ? `pnpm exec nx run web:serve-static -- --port=${e2ePort}`
      : `pnpm exec nx run web:serve -- --port=${e2ePort}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120 * 1000,
    cwd: workspaceRoot,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
