
import { test, expect } from '@playwright/test';
import { ProductPage } from '@pages/ProductPage';

test.describe('Product Catalog Tests - Automation Exercise', () => {
  let productPage: ProductPage;

  test.beforeEach(async ({ page }) => {
    productPage = new ProductPage(page);
    await productPage.goto();
  });

  /**
   * PROD-001 | AE-06
   * Verify product catalogue and product details.
   */
  test(
    'TC-AE-PROD-001: View product catalogue and product details @products @smoke @REQ-AE-PROD',
    async () => {
      // Verify catalogue heading
      await expect(
        productPage.allProductsHeading
      ).toBeVisible();

      // Verify products are displayed
      const productCount = await productPage.getProductCardsCount();

      expect(productCount).toBeGreaterThan(0);

      // Open first product details
      await productPage.viewFirstProduct();

      // Verify product information
      await expect(
        productPage.productInfoContainer
      ).toBeVisible();

      await expect(
        productPage.productName
      ).toBeVisible();

      expect(
        await productPage.getProductName()
      ).not.toBe('');

      // Verify product information fields
      expect(
        await productPage.areProductInformationFieldsVisible()
      ).toBe(true);
    }
  );

  /**
   * PROD-002 | AE-07
   * Verify product search using tshirt keyword.
   */
  test(
    'TC-AE-PROD-002: Search products using tshirt keyword @products @smoke @REQ-AE-PROD',
    async () => {
      await productPage.searchProduct('tshirt');

      // Verify search results heading
      await expect(
        productPage.searchedProductsHeading
      ).toBeVisible();

      // Verify matching products are displayed
      const productCount = await productPage.getProductCardsCount();

      expect(productCount).toBeGreaterThan(0);

      // Verify at least one result contains the search keyword
      const productNames = await productPage.getProductNames();

      const matchingProducts = productNames.filter((name) =>
        name.toLowerCase().includes('tshirt')
      );

      expect(matchingProducts.length).toBeGreaterThan(0);
    }
  );

  /**
   * PROD-003 | AE-08
   * Verify search behavior for a non-existent product.
   */
  test(
    'TC-AE-PROD-003: Search for a non-existent product @products @negative @REQ-AE-PROD',
    async () => {
      const searchKeyword = 'zznonexistentproduct987654';

      await productPage.searchProduct(searchKeyword);

      // Verify that the search operation completed
      await expect(
        productPage.searchedProductsHeading
      ).toBeVisible();

      // No matching product cards should be displayed
      const productCount = await productPage.getProductCardsCount();

      expect(productCount).toBe(0);
    }
  );

  /**
   * PROD-004 | AE-08
   * Verify search behavior with empty or whitespace input.
   */
  test(
    'TC-AE-PROD-004: Search using empty or whitespace input @products @edge @REQ-AE-PROD',
    async () => {
      await productPage.searchProduct('   ');

      // The application should respond with one of these page states.
      await expect(
        productPage.allProductsHeading.or(productPage.searchedProductsHeading)
      ).toBeVisible();
    }
  );

  /**
   * PROD-005 | AE-09
   * Verify category navigation and product filtering (Women -> Dress, Men -> Tshirts).
   */
  test(
    'TC-AE-PROD-005: Filter products by category in left sidebar @products @P1 @REQ-AE-PROD @AE-09',
    async () => {
      await productPage.applyAdBlocker();

      // 1. Filter by Women > Dress
      await productPage.selectCategory('Women', 'Dress');
      await expect(productPage.catalogHeading).toBeVisible();
      await expect(productPage.catalogHeading).toContainText(/Women\s*-\s*Dress\s*Products/i);
      expect(await productPage.getProductCardsCount()).toBeGreaterThan(0);

      // 2. Switch category to Men > Tshirts
      await productPage.selectCategory('Men', 'Tshirts');
      await expect(productPage.catalogHeading).toBeVisible();
      await expect(productPage.catalogHeading).toContainText(/Men\s*-\s*Tshirts\s*Products/i);
      expect(await productPage.getProductCardsCount()).toBeGreaterThan(0);
    }
  );

  /**
   * PROD-006 | AE-10
   * Verify brand filtering from left Brands sidebar.
   */
  test(
    'TC-AE-PROD-006: Filter products by brand in left sidebar @products @P1 @REQ-AE-PROD @AE-10',
    async () => {
      await productPage.applyAdBlocker();
      await expect(productPage.brandsSidebar).toBeVisible();

      // 1. Filter by Polo brand
      await productPage.selectBrand('Polo');
      await expect(productPage.catalogHeading).toBeVisible();
      await expect(productPage.catalogHeading).toContainText(/Brand\s*-\s*Polo\s*Products/i);
      expect(await productPage.getProductCardsCount()).toBeGreaterThan(0);

      // 2. Switch to H&M brand
      await productPage.selectBrand('H&M');
      await expect(productPage.catalogHeading).toBeVisible();
      await expect(productPage.catalogHeading).toContainText(/Brand\s*-\s*H&M\s*Products/i);
      expect(await productPage.getProductCardsCount()).toBeGreaterThan(0);
    }
  );

  /**
   * ENG-004 | AE-18
   * Verify submitting a product review on a product detail page.
   */
  test(
    'TC-AE-ENG-004: Submit product review on product detail page @eng @P1 @REQ-AE-ENG @AE-18',
    async () => {
      await productPage.applyAdBlocker();
      await productPage.viewFirstProduct();
      await expect(productPage.productInfoContainer).toBeVisible();

      const uniqueEmail = `reviewer_${Date.now()}@example.com`;
      await productPage.submitProductReview(
        'QA Reviewer',
        uniqueEmail,
        'Automated Level-3 QE review verification: product details and sizing are accurate.'
      );

      await expect(productPage.reviewSuccessAlert).toBeVisible();
      await expect(productPage.reviewSuccessAlert).toContainText(/Thank you for your review\./i);
    }
  );
});
