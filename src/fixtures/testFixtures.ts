import { test as base, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { ProductPage } from '../pages/ProductPage';
import { CartPage } from '../pages/CartPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { AccountApi } from '../api/accountApi';
import { ProductsApi } from '../api/productsApi';
import { generateUniqueUser, UserAccountData } from '../utils/testData';

export interface CleanupTracker {
  register(email: string, password: string): void;
  markDeleted(email: string): void;
}

export interface AppFixtures {
  loginPage: LoginPage;
  productPage: ProductPage;
  cartPage: CartPage;
  checkoutPage: CheckoutPage;
  accountApi: AccountApi;
  productsApi: ProductsApi;
  /** Isolated, API-provisioned disposable user automatically deleted in teardown (even on failure). */
  disposableUser: UserAccountData;
  /** Tracks accounts created via UI registration so teardown always cleans up on unexpected failure. */
  userCleanup: CleanupTracker;
}

/**
 * Custom Playwright test fixtures providing:
 * - Page Objects with automatic ad-blocker interception
 * - Typed REST API clients
 * - Worker-safe disposable user lifecycle with guaranteed teardown and cleanup status logging
 */
export const test = base.extend<AppFixtures>({
  loginPage: async ({ page }, use) => {
    const loginPage = new LoginPage(page);
    await loginPage.applyAdBlocker();
    await use(loginPage);
  },

  productPage: async ({ page }, use) => {
    const productPage = new ProductPage(page);
    await productPage.applyAdBlocker();
    await use(productPage);
  },

  cartPage: async ({ page }, use) => {
    const cartPage = new CartPage(page);
    await cartPage.applyAdBlocker();
    await use(cartPage);
  },

  checkoutPage: async ({ page }, use) => {
    const checkoutPage = new CheckoutPage(page);
    await checkoutPage.applyAdBlocker();
    await use(checkoutPage);
  },

  accountApi: async ({ request }, use) => {
    await use(new AccountApi(request));
  },

  productsApi: async ({ request }, use) => {
    await use(new ProductsApi(request));
  },

  disposableUser: async ({ accountApi }, use, testInfo) => {
    const user = generateUniqueUser(`w${testInfo.workerIndex}_usr`);
    await accountApi.createAccount(user);
    try {
      await use(user);
    } finally {
      const cleanup = await accountApi.deleteAccount(user.email, user.password);
      testInfo.annotations.push({
        type: cleanup.success ? 'cleanup_status' : 'cleanup_warning',
        description: cleanup.success
          ? `Deleted disposable account ${user.email}`
          : cleanup.message || `Account cleanup incomplete for ${user.email}`,
      });
    }
  },

  userCleanup: async ({ accountApi }, use, testInfo) => {
    const tracked = new Map<string, string>();
    const tracker: CleanupTracker = {
      register(email: string, password: string) {
        tracked.set(email, password);
      },
      markDeleted(email: string) {
        tracked.delete(email);
      },
    };

    try {
      await use(tracker);
    } finally {
      for (const [email, password] of tracked.entries()) {
        const cleanup = await accountApi.deleteAccount(email, password);
        testInfo.annotations.push({
          type: cleanup.success ? 'cleanup_status' : 'cleanup_warning',
          description: cleanup.success
            ? `Fallback teardown deleted account ${email}`
            : cleanup.message || `Fallback cleanup incomplete for ${email}`,
        });
      }
    }
  },
});

export { expect };
