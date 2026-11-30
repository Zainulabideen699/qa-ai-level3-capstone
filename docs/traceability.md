# Test Strategy, Risk Prioritization & Traceability Matrix (AE-01 to AE-24)

## 1. Scope, Assumptions & Risk Strategy

- **System Under Test (SUT)**: [https://automationexercise.com](https://automationexercise.com)
- **In-Scope**:
  - 6 UI & Cross-Layer functional areas: Authentication (`AUTH`), Product Catalog & Search (`PROD`), Shopping Cart (`CART`), Checkout & Invoicing (`CHECK`), Customer Engagement (`ENG`), and Hybrid UI/API Consistency (`INT`).
  - Backend REST API contract & CRUD verification (`API`: `/api/productsList`, `/api/brandsList`, `/api/searchProduct`, `/api/verifyLogin`, `/api/createAccount`, `/api/getUserDetailByEmail`, `/api/updateAccount`, `/api/deleteAccount`).
  - Controlled fault-injection validation (`FI-01`, `FI-02`), 8-category deterministic + AI RCA, proposal-only repair governance, and zero-download CI failure reporting.
- **Out-of-Scope**:
  - Load/stress testing, penetration testing, real monetary transactions, or bypassing anti-bot controls.
- **Key Assumptions**:
  - Automation Exercise is a public practice site subject to occasional transient HTTP 503/load spikes; CI enforces `workers: 1` and `retries: 2` to avoid abusive load.
  - All checkout tests use strictly invented dummy payment details (`generateDummyPayment()`).
  - Every test creating a user account generates a unique timestamped email and deletes the account in teardown (`disposableUser` fixture or `finally` block).

### Risk Prioritization Rubric

| Priority | Risk Tier | Selection Criteria | Coverage Policy |
| :---: | :--- | :--- | :--- |
| **P0** | Critical Revenue / Auth Path | Login, registration, catalog discovery, cart arithmetic, checkout, address accuracy | **100% Automated (Mandatory Gate)** |
| **P1** | High Functional / Contract | Negative auth, search boundaries, category/brand filters, invoice download, reviews, API CRUD & UI/API parity | **Automated across UI, API & Integration** |
| **P2** | Low / Stretch | Ancillary widgets (newsletter subscriptions, recommended carousel) | Newsletter automated (3 cases); stretch documented |

---

## 2. Bidirectional Traceability Flow

```
[Requirement / Catalogue ID (AE-01..AE-24)]
            │
            ▼
[Test Scenario Spec (TC-AE-xxx)]       <── Test Design Agent (Gate 1)
            │
            ▼
[Automated Spec + POM + Fixtures]      <── Automation Authoring Agent (Gate 2)
            │
            ▼
[Execution + Trace + JUnit/JSON/RCA]   <── Execution Orchestrator / GitHub Actions
            │
            ▼
[8-Category RCA + Competing Hypotheses]<── RCA Reporter + RCA Agent (AI / Fallback)
            │
            ▼
[Advisory Repair Proposal Diff]        <── Repair Proposal Agent (Gate 3 HITL)
            │
            ▼
[Executive Quality Scorecard]          <── Quality Reporting Agent (Gate 4 HITL)
```

---

## 3. Complete 24-Scenario Traceability Matrix (AE-01 through AE-24)

| ID | Priority | Feature | Key Steps | Test Data | Expected Outcome | Layer | Source Ref | Automated Spec & Test ID | Evidence | Status |
| :---: | :---: | :--- | :--- | :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| **AE-01** | **P0** | Account registration | Open `/login`, submit name/email, fill full profile & address, create account, delete account via UI | `generateUniqueUser('ui_reg')` | `ACCOUNT CREATED!`, `Logged in as <name>`, `ACCOUNT DELETED!` + API fallback cleanup | UI / API | TC 1 | `tests/ui/auth.spec.ts` (`TC-AE-AUTH-001`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-02** | **P0** | Valid login / logout | Provision user via API, login via UI, assert header username, logout, delete account via API | `generateUniqueUser('valid_login')` | Authenticated header visible, logout returns to `/login`, account deleted | UI | TC 2, 4 | `tests/ui/auth.spec.ts` (`TC-AE-AUTH-002`) | HTML/JUnit/RCA + stability | ✅ Automated |
| **AE-03** | **P0** | Invalid login | Submit unregistered email & wrong password on `/login` and `/api/verifyLogin` | `invalid_user_<ts>@example.com` | Error `'Your email or password is incorrect!'`; API returns `responseCode: 404` | UI / API | TC 3; API 10 | `tests/ui/auth.spec.ts` (`TC-AE-AUTH-003`), `tests/api/api.spec.ts` (`TC-AE-API-002`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-04** | P1 | Duplicate registration | Pre-create account via API, attempt UI signup with same email, cleanup via API | `generateUniqueUser('existing_user')` | Error `'Email Address already exist!'` displayed; remains on `/login` | UI | TC 5 | `tests/ui/auth.spec.ts` (`TC-AE-AUTH-004`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-05** | P1 | Login API validation | Call `POST /api/verifyLogin` with valid user, invalid user, and missing email parameter | Dynamic API user + negative payloads | Valid `200 User exists!`, invalid `404 User not found!`, missing param `400` | API | API 7, 8, 10 | `tests/api/api.spec.ts` (`TC-AE-API-001`, `TC-AE-API-002`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-06** | **P0** | Product catalogue | Open `/products`, count cards, open detail view, assert metadata; call `GET /api/productsList` | Live catalog | All Products visible, count > 0, detail fields visible; API returns typed product list | UI / API | TC 8; API 1 | `tests/ui/product.spec.ts` (`TC-AE-PROD-001`), `tests/api/api.spec.ts` (`TC-AE-API-003`) | HTML/JUnit/RCA + stability | ✅ Automated |
| **AE-07** | **P0** | Search relevance | Search `'tshirt'` in UI and `POST /api/searchProduct` | Keyword `'tshirt'` | `'Searched Products'` visible; results contain matching keyword | UI / API | TC 9; API 5 | `tests/ui/product.spec.ts` (`TC-AE-PROD-002`), `tests/api/api.spec.ts` (`TC-AE-API-004`) | HTML/JUnit/RCA + stability | ✅ Automated |
| **AE-08** | P1 | Search empty / invalid | Search nonexistent token, whitespace `'   '`, and missing `search_product` API param | `'zznonexistentproduct987654'`, `'   '` | Zero cards for nonexistent; valid page state for whitespace; API `400` when param missing | UI / API | Discovery; API 6 | `tests/ui/product.spec.ts` (`TC-AE-PROD-003`, `TC-AE-PROD-004`), `tests/api/api.spec.ts` (`TC-AE-API-004`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-09** | P1 | Category filtering | Expand Women → Dress, verify heading & products; switch to Men → Tshirts | Sidebar categories | Category headings (`WOMEN - DRESS PRODUCTS`, `MEN - TSHIRTS PRODUCTS`) & product cards > 0 | UI | TC 18 | `tests/ui/product.spec.ts` (`TC-AE-PROD-005`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-10** | P1 | Brand filtering | Click Polo and H&M brand links in sidebar; cross-check `GET /api/brandsList` | Brands `'Polo'`, `'H&M'` | Brand headings visible, products > 0, API 3 parity verified | UI / API | TC 19; API 3 | `tests/ui/product.spec.ts` (`TC-AE-PROD-006`), `tests/integration/integration.spec.ts` (`TC-AE-INT-002`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-11** | **P0** | Cart multiple items | Add two distinct products from catalog, open cart, verify row count & line totals | Catalog products 1 & 2 (+ Blue Top flow) | Both rows present with accurate price, qty, and line total | UI | TC 12 | `tests/ui/cart.spec.ts` (`TC-AE-CART-001`), `tests/generated/generated_req_ae_cart_blue_top.spec.ts` (`TC-GEN-CART-001..003`) | HTML/JUnit/RCA + screenshots | ✅ Automated |
| **AE-12** | **P0** | Quantity calculation | Set qty `4` on product details, add to cart, verify `total = unitPrice * 4`; test boundary `0` & `-1` | Qty `4`, boundary `0`, `-1` | Arithmetic matches `unitPrice * qty`; boundary behavior documented via annotations | UI | TC 13 | `tests/ui/cart.spec.ts` (`TC-AE-CART-002`, `TC-AE-CART-003`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-13** | **P0** | Remove from cart | Delete specific row by captured `#product-<id>`, then clear all items | Catalog products | Target row detaches cleanly; removing all displays `'Cart is empty!'` | UI | TC 17 | `tests/ui/cart.spec.ts` (`TC-AE-CART-004`, `TC-AE-CART-005`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-14** | **P0** | Cart persists on login | Add item as guest, login with API-provisioned account, inspect cart, cleanup | `generateUniqueUser` | Guest cart item remains visible after authentication | UI | TC 20 | `tests/ui/cart.spec.ts` (`TC-AE-CART-006`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-15** | **P0** | End-to-end order (Flagship) | Search Blue Top (qty 4) + second product (qty 1), verify totals, checkout, comment, dummy payment | `disposableUser` fixture + `generateDummyPayment()` | Grand total equals sum of line totals; `ORDER PLACED!` confirmed; guest checkout modal verified | UI | TC 14–16 | `tests/ui/checkout.spec.ts` (`TC-AE-CHECK-001`, `TC-AE-CHECK-002`) | HTML/JUnit/RCA + invoice | ✅ Automated |
| **AE-16** | **P0** | Address consistency (Flagship) | On `/checkout`, compare Delivery & Billing address cards against fixture AND `GET /api/getUserDetailByEmail` | `disposableUser` fixture | All 9 address fields match source fixture and API 14 payload exactly | UI / API | TC 23; API 14 | `tests/ui/checkout.spec.ts` (`TC-AE-CHECK-001`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-17** | P1 | Invoice download (Flagship) | Click `Download Invoice` via `page.waitForEvent('download')`, save & inspect file | Order from `TC-AE-CHECK-001` | Invoice file exists, `sizeBytes > 0`, text contains expected order total | UI | TC 24 | `tests/ui/checkout.spec.ts` (`TC-AE-CHECK-001`) | Downloaded invoice + report | ✅ Automated |
| **AE-18** | P1 | Product review | Open product detail, fill name/email/review, submit | Unique reviewer email | Alert `'Thank you for your review.'` visible | UI | TC 21 | `tests/ui/product.spec.ts` (`TC-AE-ENG-004`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-19** | P1 | Contact form upload | Open Contact Us, attach fixture file, submit, accept dialog | Sample `.txt` upload | Success banner `'Success! Your details have been submitted successfully.'` | UI | TC 6 | *Documented in `docs/test-scenarios.md` (deferred stretch)* | Coverage gap logged | ⏳ Deferred |
| **AE-20** | P2 | Subscriptions | Submit valid unique email, malformed email, and empty input in homepage footer | Dynamic email + invalid/empty | Success `'You have been successfully subscribed!'`; HTML5 validation blocks invalid/empty | UI | TC 10, 11 | `tests/generated/generated_req_ae_sub_001.spec.ts` (`TC-GEN-ENG-001..003`) | Pipeline + stability reports | ✅ Automated |
| **AE-21** | P2 | Recommended items | Scroll to bottom recommended carousel, add item, verify in cart | Carousel item | Recommended item added to cart | UI | TC 22 | *Documented in `docs/test-scenarios.md` (deferred stretch)* | Coverage gap logged | ⏳ Deferred |
| **AE-22** | P1 | Account API CRUD | Create (`POST`), Read (`GET`), Update (`PUT`), Delete (`DELETE`) account via REST API | `generateUniqueUser('crud_api')` | `201` created, `200` detail verified, `200` updated, `200` deleted & verified `404` | API | API 11–14 | `tests/api/api.spec.ts` (`TC-AE-API-005`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-23** | P1 | API method validation | Send unsupported HTTP verbs (`POST /api/productsList`, `PUT /api/brandsList`, `DELETE /api/verifyLogin`) | Invalid HTTP verbs | Custom `responseCode: 405` (`This request method is not supported.`) | API | API 2, 4 | `tests/api/api.spec.ts` (`TC-AE-API-006`) | HTML/JUnit/RCA report | ✅ Automated |
| **AE-24** | P1 | UI / API consistency | Compare `GET /api/productsList` & `GET /api/brandsList` directly against `/products` UI DOM & prices | Live catalog & brands | UI product count, sampled names/prices, and sidebar brands match REST APIs | UI / API | API 1, 3 | `tests/integration/integration.spec.ts` (`TC-AE-INT-001`, `TC-AE-INT-002`) | HTML/JUnit/RCA report | ✅ Automated |

---

## 4. Coverage Summary & Explicitly Documented Gaps

- **Core P0 Coverage**: **11 / 11 P0 scenarios automated (100%)** (`AE-01, AE-02, AE-03, AE-06, AE-07, AE-11, AE-12, AE-13, AE-14, AE-15, AE-16`).
- **Functional Area Coverage**: **6 / 6 UI & Cross-Layer functional areas automated** (`AUTH`, `PROD`, `CART`, `CHECK`, `ENG`, `INT`) + **REST APIs (`API`)**.
- **Executable Test Counts**:
  - **27 UI & Cross-Layer tests** (exceeds 18-scenario minimum) across **22 of 24 catalogue IDs** (100% of P0, 91.7% overall).
  - **8 Negative / Edge UI tests** (exceeds 6-case minimum).
  - **6 REST API tests with 20+ assertions** (exceeds 8-assertion minimum).
  - **72 Unit & Governance tests** (`tests/rca/`, `tests/agents/`, `tests/ci/`).
- **Deferred Stretch Candidates** (explicitly tracked, not P0):
  - `AE-19` (Contact Us file upload) and `AE-21` (Recommended Items carousel).

---

## 5. Pipeline Traceability Record: `REQ-AE-CART-002`

| Requirement ID | Scenario ID | Scenario Title | Spec Implementation | Reused Page Objects | Gates 1 & 2 | Visual Evidence |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `REQ-AE-CART-002` | `TC-GEN-CART-001` | Add Blue Top product to cart and verify Price Rs. 500, Qty 1, Total Rs. 500 | `tests/generated/generated_req_ae_cart_blue_top.spec.ts` | `BasePage`, `ProductPage`, `CartPage` | Approved | `reports/screenshots/1_catalog_blue_top.png`, `2_added_modal.png`, `3_cart_verified.png` |
| `REQ-AE-CART-002` | `TC-GEN-CART-002` | Add Blue Top and continue shopping, verifying item retention | `tests/generated/generated_req_ae_cart_blue_top.spec.ts` | `BasePage`, `ProductPage`, `CartPage` | Approved | `reports/screenshots/4_continue_shopping_cart.png` |
| `REQ-AE-CART-002` | `TC-GEN-CART-003` | Add Blue Top twice and verify quantity increments to 2 (Total Rs. 1000) | `tests/generated/generated_req_ae_cart_blue_top.spec.ts` | `BasePage`, `ProductPage`, `CartPage` | Approved | `reports/screenshots/5_quantity_incremented_cart.png` |
