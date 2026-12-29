import { defineConfig } from '@playwright/test'

// Local test servers must remain reachable when the host uses an HTTP proxy.
for (const name of ['NO_PROXY', 'no_proxy']) {
  process.env[name] = [process.env[name], '127.0.0.1', 'localhost'].filter(Boolean).join(',')
}

const externalUrl = process.env.UI_TEST_BASE_URL
const port = process.env.UI_TEST_PORT || '5199'
const baseURL = externalUrl || `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests/ui',
  testIgnore: process.env.UI_LIVE_AUTH === '1' ? undefined : '**/client-auth-live.spec.ts',
  fullyParallel: false,
  workers: process.env.CI ? 2 : undefined,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    launchOptions: process.env.UI_CHROMIUM_PATH
      ? { executablePath: process.env.UI_CHROMIUM_PATH }
      : {},
  },
  webServer: externalUrl ? undefined : {
    command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: baseURL,
    reuseExistingServer: false,
    env: { UI_VISUAL_TEST: '1' },
    timeout: 30_000,
  },
})
