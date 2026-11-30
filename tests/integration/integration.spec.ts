import { test, expect } from '@fixtures/testFixtures';

/**
 * Area 7: Hybrid UI + API Cross-Layer Integration Consistency (INT)
 * Implements AE-24 (UI/API consistency against API 1 and API 3).
 */
test.describe('Hybrid UI & REST API Consistency Tests (AE-24)', () => {
  test(
    'TC-AE-INT-001: Catalog UI product count and sampled product names/prices match GET /api/productsList',
    {
      tag: ['@integration', '@smoke', '@P1', '@REQ-AE-INT', '@AE-24'],
    },
    async ({ productPage, productsApi }) => {
      // 1. Fetch authoritative product catalogue from REST API (API 1)
      const apiRes = await productsApi.getProductsList();
      expect(apiRes.status).toBe(200);
      expect(apiRes.responseCode).toBe(200);
      expect(apiRes.products.length).toBeGreaterThan(0);

      // 2. Load /products UI and compare rendered product count & titles against API payload
      await productPage.goto();
      await expect(productPage.allProductsHeading).toBeVisible();

      const uiNames = (await productPage.getProductNames()).map(n => n.trim());
      expect(uiNames.length, '[AE-24][P1] UI product count matches API products count').toBe(
        apiRes.products.length
      );

      // Verify first 5 API products appear in the UI catalog with matching names
      for (const apiProduct of apiRes.products.slice(0, 5)) {
        expect(
          uiNames,
          `[AE-24][P1] UI catalog contains API product "${apiProduct.name}"`
        ).toContain(apiProduct.name.trim());
      }

      // Cross-check first product's price on its detail page against API 1
      const firstApiProduct = apiRes.products[0];
      await productPage.gotoProductDetails(firstApiProduct.id);
      await expect(productPage.productInfoContainer).toBeVisible();
      expect(await productPage.getProductName()).toBe(firstApiProduct.name.trim());
      expect((await productPage.productPrice.innerText()).trim()).toBe(firstApiProduct.price.trim());
    }
  );

  test(
    'TC-AE-INT-002: Brands sidebar in UI matches unique brands returned by GET /api/brandsList',
    {
      tag: ['@integration', '@P1', '@REQ-AE-INT', '@AE-24', '@AE-10'],
    },
    async ({ productPage, productsApi }) => {
      // 1. Fetch brands list from REST API (API 3)
      const apiBrandsRes = await productsApi.getBrandsList();
      expect(apiBrandsRes.status).toBe(200);
      expect(apiBrandsRes.responseCode).toBe(200);
      expect(apiBrandsRes.brands.length).toBeGreaterThan(0);

      const uniqueApiBrands = Array.from(
        new Set(apiBrandsRes.brands.map(b => b.brand.trim().toLowerCase()))
      );

      // 2. Read brands displayed in the UI sidebar on /products
      await productPage.goto();
      await expect(productPage.brandsSidebar).toBeVisible();
      const uiBrands = (await productPage.getSidebarBrandNames()).map(b => b.toLowerCase());

      expect(uiBrands.length).toBeGreaterThan(0);

      // Assert every unique brand returned by API 3 is present in the UI Brands sidebar
      for (const brand of uniqueApiBrands) {
        expect(uiBrands, `[AE-24][P1] UI sidebar displays API brand "${brand}"`).toContain(brand);
      }
    }
  );
});
