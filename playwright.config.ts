import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de extremo a extremo sobre la BUILD DE PRODUCCIÓN (con CSP y service worker).
 * En CI se instala Chromium con `npx playwright install --with-deps chromium`.
 * En local se puede usar un Chrome ya instalado: E2E_CHROME_PATH=/usr/bin/google-chrome
 */
const executablePath = process.env.E2E_CHROME_PATH;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    locale: 'es-ES',
    ...devices['Pixel 7'],
    launchOptions: {
      ...(executablePath === undefined ? {} : { executablePath }),
      args: ['--no-sandbox'],
    },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
