import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.TURNFIX_JURY_E2E_PORT || 41749);
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e/jury-isolated',
  outputDir: process.env.TURNFIX_JURY_E2E_OUTPUT || './node_modules/.cache/jury-isolated-results',
  reporter: 'list',
  workers: 1,
  use: { ...devices['Desktop Chrome'], baseURL: origin, locale: 'de-DE', serviceWorkers: 'block' },
  projects: [
    { name: 'desktop' },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 } } },
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js --config ../client/playwright.jury-vite.config.ts --host 127.0.0.1 --port ${port} --strictPort --force`,
    cwd: '../jury-portal',
    env: { VITE_SOCKET_URL: origin },
    url: `${origin}/jury/`,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
