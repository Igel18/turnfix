import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.TURNFIX_CLIENT_E2E_PORT || 41750);
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e/turnfix-isolated',
  outputDir: process.env.TURNFIX_CLIENT_E2E_OUTPUT || './node_modules/.cache/turnfix-isolated-results',
  reporter: 'list',
  workers: 1,
  timeout: 60000,
  use: { ...devices['Desktop Chrome'], baseURL: origin, locale: 'de-DE', serviceWorkers: 'block' },
  webServer: {
    command: `node node_modules/vite/bin/vite.js --config playwright.turnfix-vite.config.ts --host 127.0.0.1 --port ${port} --strictPort --force`,
    url: origin,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
