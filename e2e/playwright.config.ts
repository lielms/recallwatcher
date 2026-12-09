import { defineConfig, devices } from '@playwright/test';
import { TEST_DATABASE_URL } from '../apps/api/test/test-env';

export default defineConfig({
  testDir: './tests',
  globalSetup: './support/global-setup.ts',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // API against the TEST database, on its own port
      command: 'npx tsx src/server.ts',
      cwd: '../apps/api',
      url: 'http://localhost:3101/health',
      env: { PORT: '3101', DATABASE_URL: TEST_DATABASE_URL },
    },
    {
      // Web app, pointed at that API
      command: 'npm run dev -- --port 5174 --strictPort',
      cwd: '../apps/web',
      url: 'http://localhost:5174',
      env: { API_URL: 'http://localhost:3101' },
    },
  ],
});