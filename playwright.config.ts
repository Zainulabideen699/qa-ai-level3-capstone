import { defineConfig, devices } from '@playwright/test';
import { envConfig } from './config/environment';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: envConfig.isCi,
  retries: envConfig.isCi ? envConfig.ciRetries : 0,
  workers: envConfig.isCi ? envConfig.maxCiWorkers : undefined,
  reporter: envConfig.isCi
    ? [
        ['list'],
        ['html', { open: 'never' }],
        ['json', { outputFile: 'reports/playwright-results.json' }],
        ['junit', { outputFile: 'reports/junit-results.xml' }],
        ['./tools/rca/rcaReporter.ts'],
      ]
    : [
        ['html', { open: 'never' }],
        ['json', { outputFile: 'reports/playwright-results.json' }],
        ['junit', { outputFile: 'reports/junit-results.xml' }],
        ['./tools/rca/rcaReporter.ts'],
      ],
  use: {
    baseURL: envConfig.baseUrl,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'Google Chrome',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
      },
    },
  ],
});
