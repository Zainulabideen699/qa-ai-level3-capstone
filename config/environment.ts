/**
 * Non-secret environment and execution settings for the Playwright test framework.
 * Secrets (API keys, email tokens) must NEVER be stored here — inject via CI secrets or local .env.
 */
export interface EnvironmentConfig {
  baseUrl: string;
  isCi: boolean;
  defaultTimeoutMs: number;
  navigationTimeoutMs: number;
  maxCiWorkers: number;
  ciRetries: number;
  reportsDir: string;
  rcaReportsDir: string;
}

export const envConfig: EnvironmentConfig = {
  baseUrl: process.env.BASE_URL || 'https://automationexercise.com',
  isCi: Boolean(process.env.CI),
  defaultTimeoutMs: 30_000,
  navigationTimeoutMs: 30_000,
  maxCiWorkers: 1,
  ciRetries: 2,
  reportsDir: 'reports',
  rcaReportsDir: 'reports/rca',
};
