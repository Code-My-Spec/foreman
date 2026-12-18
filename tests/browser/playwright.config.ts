import { defineConfig } from '@playwright/test';

// FOREMAN_URL is where `just test-browser` has started foreman on a fresh, empty database.
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { baseURL: process.env.FOREMAN_URL ?? 'http://127.0.0.1:4310' },
});
