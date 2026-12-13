import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

import { getDatabaseConnection } from './src/server/db/connection.mjs';
const testStorageStatePath = process.env.E2E_STORAGE_STATE_PATH;
const useProduction = process.env.PLAYWRIGHT_USE_PRODUCTION === '1';
const isolatedSessionSecret = randomBytes(32).toString('hex');
if (!testStorageStatePath || process.env.PLAYWRIGHT_TEST !== '1') {
  throw new Error('Run Playwright through the npm test scripts so the per-run PostgreSQL schema and credentials are isolated.');
}

const adminPassword = process.env.ADMIN_PASSWORD;
if (!adminPassword) throw new Error('The isolated test runner must supply ADMIN_PASSWORD.');

getDatabaseConnection();

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  outputDir: './test-results/playwright',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'test-results/report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile-375x812', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'mobile-390x844', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'tablet-768x1024', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'desktop-1440x900', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `node node_modules/next/dist/bin/next ${useProduction ? 'start' : 'dev --webpack'} -H 127.0.0.1 -p 3100`,
    url: 'http://127.0.0.1:3100',
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      PLAYWRIGHT_TEST: '1',
      // Local browser fixtures exercise password auth without contacting a real identity provider.
      NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith('demo-') &&
        /^(localhost|127\.0\.0\.1):\d+$/.test(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST || '')
        ? process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '' : '',
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
      TURNSTILE_SECRET_KEY: '',
      TRUSTED_CLIENT_IP_HEADER: 'x-forwarded-for',
      SESSION_SECRET: isolatedSessionSecret,
      ADMIN_SESSION_SECRET: isolatedSessionSecret,
      TEST_DATABASE_URL: process.env.TEST_DATABASE_URL!,
      TEST_DATABASE_SCHEMA: process.env.TEST_DATABASE_SCHEMA!,
      ADMIN_EMAIL: process.env.ADMIN_EMAIL || 'admin@smartresume.ai',
      ADMIN_PASSWORD: adminPassword,
      E2E_LIVE_GEMINI: process.env.E2E_LIVE_GEMINI || '0',
      E2E_GEMINI_TELEMETRY_PATH: process.env.E2E_GEMINI_TELEMETRY_PATH || '',
      GEMINI_API_KEY: process.env.E2E_LIVE_GEMINI === '1' ? (process.env.E2E_GEMINI_API_KEY || '') : '',
      GOOGLE_API_KEY: '',
      PORT: '3100',
    },
  },
});
