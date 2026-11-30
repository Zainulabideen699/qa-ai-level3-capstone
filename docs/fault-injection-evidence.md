# Controlled Fault-Injection Exercises & Failure Classification Evidence Pack

**Assessment Reference**: PDF Section 2 (Outcomes & Acceptance Gates), Section 12 (Controlled Fault-Injection Exercises), and Section 16 (Mandatory Gates: Two Properly Labelled Fault-Injection RCAs & One Human-Reviewed Patch Validation)  
**Dedicated Branch**: `fi/controlled-repair-validation` (branched from `master` @ `d864ac7`)  
**System Under Test (SUT)**: `https://automationexercise.com`

> [!IMPORTANT]
> **Governance Disclaimer**: Neither `FI-01` nor `FI-02` represents a real defect in `https://automationexercise.com`. Both failures were intentionally injected under controlled test conditions to prove that the RCA engine and Repair Proposal Agent accurately separate automation script bugs and network transport failures from real product defects.

---

## Executive Summary

| Exercise / Event | Classification | Confidence | Matched Rule | Agent 5 Proposal | Real Product Defect? | Verified Artifact |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| **FI-01: Script Fault** (dedicated branch commit `9b4fa80` → fix `c0cc1ca`) | `TEST_SCRIPT_DEFECT` | **0.95** | `RULE_P7_INVALID_SELECTOR_SYNTAX` | `PROP-FI-01-BRANCH-FAIL-01` (`PROPOSED`, `TEST_SCRIPT`, HITL `true`) | **No (Injected)** | `reports/rca/rca-report-FI-01-BRANCH-FAIL.json` → `FI-01-BRANCH-PASS.json` |
| **FI-02: Network Fault** (local-only `page.route()` abort) | `ENVIRONMENT_OR_NETWORK` | **0.95** | `RULE_P2_ENVIRONMENT_OR_NETWORK` | `PROP-FI-02-BRANCH-FAIL-01` (`NO_ACTION`, `INFRASTRUCTURE`) | **No (Injected)** | `reports/rca/rca-report-FI-02-BRANCH-FAIL.json` |
| **Genuine Unplanned Event** (live DNS outage during `MASTER-REG-VERIFY`) | `ENVIRONMENT_OR_NETWORK` | **0.95 / 0.85** | `RULE_P2_ENVIRONMENT_OR_NETWORK` | No test edit required; re-ran 2/2 green online | **No (Host Network)** | `reports/rca/rca-report-MASTER-REG-VERIFY.json` |

---

## 1. Exercise FI-01: Controlled Test-Script Fault & Human-Reviewed Repair PR

### Objective
Demonstrate on a dedicated Git branch that an intentionally injected test-script defect is:
1. Accurately detected and classified as `TEST_SCRIPT_DEFECT` (not `PRODUCT_DEFECT`),
2. Traced to the exact failing file, line, and introducing commit SHA,
3. Handled by a **proposal-only** Agent 5 remediation diff requiring Gate 3 human sign-off, and
4. Resolved via a minimal human-reviewed commit with verified after-fix passing execution.

### Commit & Execution Audit Trail

| Stage | Git Commit | Execution ID | Result | Artifact |
| :--- | :---: | :--- | :---: | :--- |
| **1. Clean Baseline (Before)** | `d864ac7` (`master`) | Regression baseline | ✅ **PASSED** (`TC-AE-AUTH-003`, `3.1s`) | Clean `master` |
| **2. Injected Fault Commit** | `9b4fa80` (`master` / `fi/controlled-repair-validation`) | `FI-01-BRANCH-FAIL` | ❌ **FAILED** (expected, `3.5s`) | [rca-report-FI-01-BRANCH-FAIL.json](../reports/rca/rca-report-FI-01-BRANCH-FAIL.json) |
| **3. Agent 5 Advisory Proposal** | `9b4fa80` (no source edits) | `FI-01-BRANCH-FAIL` | 🛠️ **PROPOSED** (Gate 3 HITL `true`) | [proposal-FI-01-BRANCH-FAIL.md](../reports/proposals/proposal-FI-01-BRANCH-FAIL.md) |
| **4. Minimal Validated Fix Commit** | `c0cc1ca` (`master` / `fi/controlled-repair-validation`) | `FI-01-BRANCH-PASS` | ✅ **PASSED** (`1/1`, `3.6s`) | [rca-report-FI-01-BRANCH-PASS.json](../reports/rca/rca-report-FI-01-BRANCH-PASS.json) |

### Injected Change (`9b4fa80` in `tests/ui/auth.spec.ts:108`)
```typescript
// Intentionally malformed CSS selector syntax (missing closing bracket ']')
await loginPage.page.locator("button[data-qa='login-button'").click();
```

### Observed Failure & RCA Evidence
- **Failing Location**: `tests/ui/auth.spec.ts:108:67`
- **Error Message**: `Error: locator.click: Unexpected token "" while parsing css selector "button[data-qa='login-button'". Did you mean to CSS.escape it?`
- **Captured Artifacts**: `screenshot`, `video`, and `trace.zip` recorded in `reports/rca/rca-report-FI-01-BRANCH-FAIL.json`.
- **Classification**: `TEST_SCRIPT_DEFECT` (Confidence: **0.95**, Rule: `RULE_P7_INVALID_SELECTOR_SYNTAX`).
- **Competing Hypotheses Considered**:
  - *Alternative 1*: Recent POM refactor regression — **Ruled out** because stack trace points directly to `tests/ui/auth.spec.ts:108` introduced in commit `9b4fa80`, not `src/pages/LoginPage.ts`.
  - *Alternative 2*: Unexpected DOM structure change (`LOCATOR_OR_UI_CHANGE`) — **Ruled out** because Playwright failed during CSS selector *parsing* before querying the live DOM.
  - *Alternative 3*: Real `PRODUCT_DEFECT` — **Ruled out** because no HTTP 500 or application error occurred; the login page loaded cleanly.

### Human Rebuttal, Gate 3 Decision & Validated Fix (`c0cc1ca`)
- **Agent 5 Advisory Proposal**: `PROP-FI-01-BRANCH-FAIL-01` (`status: PROPOSED`, `targetType: TEST_SCRIPT`, `requiresHumanApproval: true`, zero autonomous edits).
- **Human Review Decision**: **APPROVED (Gate 3)**. Confirmed commit `9b4fa80` introduced the malformed selector line. Applied a surgical 1-line fix (`c0cc1ca`) restoring `await loginPage.login(invalidEmail, invalidPassword);` without altering or weakening any assertions.
- **Post-Fix Validation**: Re-executed `TC-AE-AUTH-003` (`PW_EXECUTION_ID=FI-01-BRANCH-PASS`) → **1/1 PASSED in 3.6s** (`reports/rca/rca-report-FI-01-BRANCH-PASS.json`).

---

## 2. Exercise FI-02: Controlled Local Network Fault Injection

### Objective
Demonstrate that a Playwright `page.route()` network transport abort (strictly scoped to the local browser test context—never affecting the live public website) is accurately classified as `ENVIRONMENT_OR_NETWORK`, produces a `NO_ACTION` repair decision, and avoids any false `PRODUCT_DEFECT` claim.

### Controlled Mechanism (`tools/fault-injection/fi02_network_failure.spec.ts`)
```typescript
const probeUrl = 'https://automationexercise.com/fi02-network-probe';
await page.route(probeUrl, async route => {
  await route.abort('connectionreset');
});
await page.goto(probeUrl);
```

### Before / Injected / After Evidence

| Stage | Target | Execution ID | Result | Artifact |
| :--- | :--- | :--- | :---: | :--- |
| **1. Clean Baseline (No Route Abort)** | Normal SUT navigation (`TC-AE-AUTH-003` / `TC-AE-PROD-001`) | `FI-01-BRANCH-PASS` | ✅ **PASSED** (`1/1`) | [rca-report-FI-01-BRANCH-PASS.json](../reports/rca/rca-report-FI-01-BRANCH-PASS.json) |
| **2. Local Route Abort Injection** | `tools/fault-injection/fi02_network_failure.spec.ts` | `FI-02-BRANCH-FAIL` | ❌ **FAILED** (expected, `569ms`) | [rca-report-FI-02-BRANCH-FAIL.json](../reports/rca/rca-report-FI-02-BRANCH-FAIL.json) |
| **3. Agent 5 Advisory Proposal** | `RepairProposalAgent` | `FI-02-BRANCH-FAIL` | 🛡️ **`NO_ACTION`** (`INFRASTRUCTURE`) | [proposal-FI-02-BRANCH-FAIL.md](../reports/proposals/proposal-FI-02-BRANCH-FAIL.md) |

### Observed Failure & RCA Evidence
- **Failing Location**: `tools/fault-injection/fi02_network_failure.spec.ts:35:16`
- **Error Message**: `Error: page.goto: net::ERR_CONNECTION_RESET at https://automationexercise.com/fi02-network-probe`
- **Captured Artifacts**: `screenshot`, `video`, and `trace.zip` recorded in `reports/rca/rca-report-FI-02-BRANCH-FAIL.json`.
- **Classification**: `ENVIRONMENT_OR_NETWORK` (Confidence: **0.95**, Rule: `RULE_P2_ENVIRONMENT_OR_NETWORK`).
- **Competing Hypotheses Considered**:
  - *Alternative 1*: Public SUT outage / rate-limiting — **Ruled out** upon inspecting `fi02_network_failure.spec.ts:28-30`, which explicitly aborts `probeUrl` via local `page.route('...').abort('connectionreset')`.
  - *Alternative 2*: Real `PRODUCT_DEFECT` — **Ruled out** because TCP transport reset occurred prior to receiving any HTTP server response.

### Human Rebuttal & Gate 3 Decision
- **Agent 5 Decision**: `PROP-FI-02-BRANCH-FAIL-01` emitted `status: NO_ACTION`, `targetType: INFRASTRUCTURE`, correctly refusing to patch test assertions or file a false SUT bug.
- **Human Review Decision**: **VERIFIED & CLOSED**. Confirmed the fault is strictly local test-context route interception (`FI-02`); no product bug filed and no test assertions weakened.

---

## 3. Genuine Unplanned Non-Product Failure Classification (Real-World Evidence)

In addition to controlled injections `FI-01` and `FI-02`, the RCA engine was validated against a **genuine, unplanned failure** during the full 33-test regression run (`PW_EXECUTION_ID=MASTER-REG-VERIFY` on `master` @ `d864ac7`):

- **What Happened**: The local execution workstation entered sleep mode mid-run, temporarily interrupting DNS/network egress while `TC-AE-INT-002` and `TC-AE-AUTH-001` executed (`getaddrinfo ENOTFOUND automationexercise.com` and `net::ERR_ADDRESS_UNREACHABLE`).
- **Automated RCA Classification**:
  - `TC-AE-INT-002`: Classified as **`ENVIRONMENT_OR_NETWORK`** (Confidence: **0.95**, `RULE_P2_ENVIRONMENT_OR_NETWORK`).
  - `TC-AE-AUTH-001`: Classified as **`ENVIRONMENT_OR_NETWORK`** (Confidence: **0.85**).
  - **Zero false `PRODUCT_DEFECT` escalations.**
- **Human Review & Validation**: Re-ran both affected tests online with **zero code changes** → **2 / 2 PASSED** (`TC-AE-INT-002` in `10.4s`, `TC-AE-AUTH-001` in `11.5s`), proving the RCA engine cleanly prevented unnecessary bug filing or test script churn.
- **Evidence Artifact**: [rca-report-MASTER-REG-VERIFY.json](../reports/rca/rca-report-MASTER-REG-VERIFY.json).
