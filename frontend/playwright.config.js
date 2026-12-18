import fs from 'node:fs'
import { defineConfig } from '@playwright/test'

/**
 * E2E de Domu.
 *
 * - `webServer`: si el stack no está corriendo, Playwright levanta
 *   Vite (app) y el backend (API) antes de ejecutar; si ya están en
 *   marcha, los reutiliza. La base de datos debe estar disponible
 *   para que el backend arranque (docker compose up -d db, o el
 *   servicio local).
 * - Chromium: en entornos musl (Alpine) el del sistema es el único
 *   que arranca; en Windows/macOS se usa el bundle de Playwright
 *   (`npx playwright install chromium` si falta).
 */
const SYSTEM_CHROMIUM = '/usr/bin/chromium'
const executablePath = fs.existsSync(SYSTEM_CHROMIUM)
  ? SYSTEM_CHROMIUM
  : undefined

const baseURL = process.env.E2E_BASE_URL || 'http://localhost:5173'
const apiHealth = process.env.E2E_API_URL || 'http://127.0.0.1:3000/api/v1/health'

export default defineConfig({
  // Los E2E viven dentro de `test/` (Vitest los excluye en vite.config.js).
  testDir: './test/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath },
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
  webServer: [
    {
      command: 'npm run dev',
      url: baseURL,
      reuseExistingServer: true,
      timeout: 60000,
    },
    {
      command: 'npm run start',
      cwd: '../backend',
      url: apiHealth,
      reuseExistingServer: true,
      timeout: 60000,
    },
  ],
})
