import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5179'

export default defineConfig({
  testDir: './tests',
  use: { baseURL },
  webServer: {
    command: 'node scripts/dev.mjs --host 127.0.0.1 --port 5179 --strictPort',
    env: { DASHBOARD_API_PORT: '8019' },
    url: `${baseURL}/api/dashboard`,
    reuseExistingServer: !process.env.CI,
  },
})
