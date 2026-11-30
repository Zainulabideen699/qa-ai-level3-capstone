import * as path from 'path';
import { test, expect } from '@fixtures/testFixtures';
import { generateDummyPayment, parseCurrencyAmount } from '@utils/testData';

/**
 * Area 4: Checkout, Order Processing, Address Consistency & Invoicing (CHECK)
 * Implements the Section 6 Flagship Purchase Journey (AE-15, AE-16, AE-17).
 * Uses custom Playwright fixtures for isolated user provisioning and guaranteed cleanup.
 */
test.describe('Checkout, Address Verification & Invoicing - Flagship Purchase Journey', () => {
  test(
    'TC-AE-CHECK-001: Flagship E2E purchase journey with quantity calculation, address consistency, dummy payment, and invoice download',
    {
      tag: ['@checkout', '@smoke', '@P0', '@REQ-AE-CHECK', '@AE-15', '@AE-16', '@AE-17'],
    },
    async ({ loginPage, productPage, cartPage, checkoutPage, accountApi, disposableUser }, testInfo) => {
      test.slow();
      // 1. Authenticate with isolated disposable user fixture (auto-deleted in fixture teardown)
      await loginPage.goto();
      await expect(loginPage.loginFormHeading).toBeVisible();
      await loginPage.login(disposableUser.email, disposableUser.password);
      await expect(loginPage.loggedInUserText).toContainText(disposableUser.name);

      // 2. Navigate to Products, search a known live product, and open details
      await productPage.goto();
      await expect(productPage.allProductsHeading).toBeVisible();
      await productPage.searchProduct('Blue Top');
      await expect(productPage.searchedProductsHeading).toBeVisible();
      expect(await productPage.getProductCardsCount()).toBeGreaterThan(0);

      await productPage.viewFirstProduct();
      await expect(productPage.productInfoContainer).toBeVisible();

      const firstProductName = await productPage.getProductName();
      const firstUnitPrice = parseCurrencyAmount((await productPage.productPrice.innerText()).trim());
      expect(firstProductName.length).toBeGreaterThan(0);
      expect(firstUnitPrice).toBeGreaterThan(0);

      // 3. Set quantity to 4, add to cart, and verify item name, quantity, and calculated total
      await productPage.setQuantity(4);
      await productPage.addToCartFromDetails();
      await expect(productPage.cartModal).toBeVisible();
      await productPage.clickViewCartFromModal();

      await expect(cartPage.cartTable).toBeVisible();
      const firstCartRow = cartPage.getProductRowByIndex(0);
      const firstRowDetails = await cartPage.getRowDetails(firstCartRow);
      expect(firstRowDetails.title, '[AE-12][P0] First item title matches product detail').toBe(firstProductName);
      expect(firstRowDetails.quantity, '[AE-12][P0] First item quantity equals 4').toBe(4);
      expect(firstRowDetails.totalNumber, '[AE-12][P0] Line total equals unitPrice * 4').toBe(firstUnitPrice * 4);

      // 4. Add a second distinct product (Men Tshirt, product ID 2) and validate both line totals + sum
      await productPage.gotoProductDetails(2);
      await expect(productPage.productInfoContainer).toBeVisible();
      const secondProductName = await productPage.getProductName();
      const secondUnitPrice = parseCurrencyAmount((await productPage.productPrice.innerText()).trim());
      expect(secondProductName).not.toBe(firstProductName);

      await productPage.setQuantity(1);
      await productPage.addToCartFromDetails();
      await expect(productPage.cartModal).toBeVisible();
      await productPage.clickViewCartFromModal();

      expect(await cartPage.getCartRowCount(), '[AE-11][P0] Cart holds 2 distinct products').toBe(2);
      const row0 = await cartPage.getRowDetails(cartPage.getProductRowByIndex(0));
      const row1 = await cartPage.getRowDetails(cartPage.getProductRowByIndex(1));
      const expectedGrandTotal = row0.totalNumber + row1.totalNumber;
      expect(expectedGrandTotal).toBe(firstUnitPrice * 4 + secondUnitPrice);

      // 5. Proceed to checkout and validate delivery + billing addresses against fixture AND API 14
      await cartPage.proceedToCheckout();
      await expect(checkoutPage.deliveryAddressBox).toBeVisible();
      await expect(checkoutPage.billingAddressBox).toBeVisible();

      const apiDetail = await accountApi.getUserDetailByEmail(disposableUser.email);
      expect(apiDetail.responseCode, '[AE-16][P0] API 14 returns user record').toBe(200);
      expect(apiDetail.user.address1).toBe(disposableUser.address1);

      const deliveryText = await checkoutPage.getDeliveryAddressText();
      const billingText = await checkoutPage.getBillingAddressText();

      const expectedAddressFragments = [
        `${disposableUser.firstname} ${disposableUser.lastname}`,
        disposableUser.company,
        disposableUser.address1,
        disposableUser.address2,
        disposableUser.city,
        disposableUser.state,
        disposableUser.zipcode,
        disposableUser.country,
        disposableUser.mobile_number,
      ];

      for (const fragment of expectedAddressFragments) {
        expect(deliveryText, `[AE-16][P0] Delivery address contains "${fragment}"`).toContain(fragment);
        expect(billingText, `[AE-16][P0] Billing address contains "${fragment}"`).toContain(fragment);
      }

      // Verify order review arithmetic grand total matches sum of line totals
      const displayedGrandTotal = await checkoutPage.getOrderGrandTotal();
      expect(displayedGrandTotal, '[AE-15][P0] Checkout grand total matches arithmetic sum').toBe(expectedGrandTotal);

      // 6. Enter order comment, submit invented dummy payment details, verify order placement
      await checkoutPage.submitOrderReview('Flagship Level-3 QE automated order verification.');
      const dummyPayment = generateDummyPayment(`${disposableUser.firstname} ${disposableUser.lastname}`);
      await checkoutPage.submitDummyPayment(dummyPayment);

      await expect(checkoutPage.orderPlacedHeading, '[AE-15][P0] Order placed confirmation visible').toBeVisible();
      await expect(checkoutPage.orderConfirmationMessage).toBeVisible();

      // 7. Capture invoice via Playwright download event and validate non-empty plausible content
      const invoicePath = testInfo.outputPath(`invoice-${Date.now()}.txt`);
      const invoice = await checkoutPage.downloadAndInspectInvoice(invoicePath);
      expect(path.basename(invoice.suggestedFilename), '[AE-17][P1] Invoice file name present').toMatch(/invoice/i);
      expect(invoice.sizeBytes, '[AE-17][P1] Downloaded invoice file is non-empty').toBeGreaterThan(0);
      expect(invoice.textPreview, '[AE-17][P1] Invoice content includes order total').toContain(
        String(expectedGrandTotal)
      );
    }
  );

  test(
    'TC-AE-CHECK-002: Guest checkout redirects through login modal and preserves cart into checkout review',
    {
      tag: ['@checkout', '@P0', '@REQ-AE-CHECK', '@AE-15'],
    },
    async ({ productPage, cartPage, loginPage, checkoutPage, disposableUser }) => {
      test.slow();
      // 1. Add product as unauthenticated guest
      await productPage.goto();
      await productPage.addProductToCartByIndex(0);
      await productPage.clickViewCartFromModal();
      expect(await cartPage.getCartRowCount()).toBe(1);

      // 2. Click Proceed To Checkout and verify guest login/register modal appears
      await cartPage.proceedToCheckout();
      await expect(checkoutPage.checkoutModal).toBeVisible();

      // 3. Follow Register/Login link, authenticate with disposable user, return to cart
      await checkoutPage.checkoutModalLoginLink.click();
      await expect(loginPage.loginFormHeading).toBeVisible();
      await loginPage.login(disposableUser.email, disposableUser.password);
      await expect(loginPage.loggedInUserText).toContainText(disposableUser.name);

      // 4. Re-open cart and verify checkout review page renders preserved item & address
      await cartPage.goto();
      expect(await cartPage.getCartRowCount()).toBe(1);
      await cartPage.proceedToCheckout();
      await expect(checkoutPage.deliveryAddressBox).toBeVisible();
      expect(await checkoutPage.getDeliveryAddressText()).toContain(disposableUser.address1);
    }
  );
});
