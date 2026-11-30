# AI Level-3 Quality Engineering Capstone

Production-style Playwright + TypeScript test automation and multi-agent Quality Engineering framework for [Automation Exercise](https://automationexercise.com).

---

## 1. Repository Information

- **Project**: AI Level-3 Quality Engineering Capstone (`qa-ai-level3`)
- **GitHub Repository**: [https://github.com/Zainulabideen699/qa-ai-level3-capstone](https://github.com/Zainulabideen699/qa-ai-level3-capstone)
- **System Under Test (SUT)**: [https://automationexercise.com](https://automationexercise.com)
- **Active Branch**: `master`
- **CI/CD Pipeline**: [GitHub Actions — Playwright Tests](https://github.com/Zainulabideen699/qa-ai-level3-capstone/actions)

---

## 2. Project Overview & Key Capabilities

- **Full-Stack POM & Custom Fixture Architecture**: Resilient Page Objects (`BasePage`, `LoginPage`, `ProductPage`, `CartPage`, `CheckoutPage`), typed REST API clients (`AccountApi`, `ProductsApi`), non-secret environment configuration (`config/environment.ts`), and Playwright `test.extend` fixtures (`src/fixtures/testFixtures.ts`) with guaranteed disposable user teardown.
- **Complete 6-Area Coverage + Flagship Purchase Journey**: **27 UI & Cross-Layer tests** spanning all 6 functional areas (`AUTH`, `PROD`, `CART`, `CHECK`, `ENG`, `INT`), **100% of P0 scenarios** (`AE-01`–`AE-16`), **8 negative/edge UI cases**, and **6 REST API tests (20+ assertions)**.
- **Six-Role Multi-Agent Pipeline & HITL Governance**: Test Design, Automation Authoring, Execution Orchestrator, 8-Category RCA, Proposal-Only Repair, and Quality Reporting—enforced by 4 mandatory Human-in-the-Loop gates.
- **Multi-Provider LLM + Deterministic Fallback**: Supports **Anthropic Claude** (`ANTHROPIC_API_KEY`, priority #1), Google Gemini (`GEMINI_API_KEY`), OpenAI (`OPENAI_API_KEY`), and a zero-dependency deterministic `ModelFreeFallbackProvider`.
- **Zero-Download CI Failure Reporting**: Every GitHub Actions run publishes a structured **Failed Test Cases list + full ANSI-free redacted Error Details + Stack Traces + Retry History + RCA Diagnosis** directly to the GitHub Actions Job Summary (`$GITHUB_STEP_SUMMARY`) alongside native `::error` annotations, JUnit/JSON/HTML/RCA artifacts, and Resend email notifications.
- **Controlled Fault Injection & Repeatability**: Verified `FI-01` (`TEST_SCRIPT_DEFECT`) and `FI-02` (`ENVIRONMENT_OR_NETWORK`) exercises plus a verified **3-run consecutive smoke stability gate (36/36 passed, 100%)**.

---

## 3. Architecture & Workflow Roles

For full contracts, schemas, and state transitions, see [docs/architecture.md](docs/architecture.md) and [agents/orchestrator.md](agents/orchestrator.md).

```mermaid
flowchart TD
    Req["Requirement Input"] --> R1["1. Test Design Agent<br/>(EP, BVA, Risk Matrix)"]
    R1 --> G1{"Gate 1 (HITL)<br/>Scenario Approval"}
    G1 -->|Approved| R2["2. Automation Authoring Agent<br/>(POM + Fixtures + AST Checks)"]
    R2 --> G2{"Gate 2 (HITL)<br/>Code Review & Execution Auth"}
    G2 -->|Approved| R3["3. Execution Orchestrator<br/>(Child Runner + Traces + JUnit/JSON/RCA)"]
    R3 -->|Failure| R4["4. RCA Agent<br/>(8-Category Rule Engine + AI Enrichment)"]
    R3 -->|Passed| R6["6. Quality Reporting Agent<br/>(Scorecard, Trends & Release Gate)"]
    R4 --> R5["5. Repair Proposal Agent<br/>(Proposal-Only Minimal Diffs)"]
    R5 --> G3{"Gate 3 (HITL)<br/>Patch Review"}
    G3 --> R6
    R6 --> G4{"Gate 4 (HITL)<br/>Release GO / NO_GO Sign-Off"}
```

---

## 4. Prerequisites, Setup & Environment Variables

### Prerequisites
- **Node.js**: v18.x, v20.x, or v22.x LTS
- **npm**: v9.x or higher
- **Browser**: Google Chrome (`channel: 'chrome'` in `playwright.config.ts`)

### Quick Start
```bash
npm install
npx playwright install chrome
# On Linux / CI:
npx playwright install chrome --with-deps
```

### Environment Configuration
Copy [.env.example](.env.example) to `.env` if testing live LLM providers locally (never commit `.env` or real keys):
```env
BASE_URL=https://automationexercise.com
ANTHROPIC_API_KEY=          # Priority 1 (Anthropic Claude)
ANTHROPIC_MODEL=claude-sonnet-4-20250514
GEMINI_API_KEY=             # Priority 2 (Google Gemini)
OPENAI_API_KEY=             # Priority 3 (OpenAI)
```
When no API keys are provided, `ProviderFactory` automatically activates `ModelFreeFallbackProvider` with zero cloud dependency.

---

## 5. Available npm Commands

| Command | Script | Purpose |
| :--- | :--- | :--- |
| `npm run test:regression` | `playwright test tests/ui tests/api tests/integration tests/generated --workers=1` | Runs the complete 33-test SUT regression suite across all 6 functional areas + REST APIs. |
| `npm run test:checkout` | `playwright test tests/ui/checkout.spec.ts --workers=1` | Runs the Section 6 Flagship purchase journey (`AE-15`, `AE-16`, `AE-17`). |
| `npm run test:integration` | `playwright test tests/integration/integration.spec.ts --workers=1` | Runs cross-layer UI vs. REST API consistency tests (`AE-24`). |
| `npm run test:unit` | `playwright test tests/ci tests/rca tests/agents --workers=1` | Runs all 72 unit/governance tests (RCA, Repair, Quality, Claude LLM, CI Summary). |
| `npm run typecheck` | `tsc --noEmit` | Runs strict TypeScript compiler checks across `config/`, `src/`, and `tests/`. |
| `npm run check:hygiene` | `node scripts/check_code_hygiene.js` | Static guardrail check (zero sleeps, zero force clicks, zero secrets, valid CI YAML/JS). |
| `npm run ci:summary` | `tsx tools/ci/pipelineFailureSummary.ts` | Generates zero-download Markdown failure summary & annotations from an RCA JSON report. |
| `npm run agents:pipeline` | `tsx tools/agents/runPipeline.ts` | Runs the multi-agent pipeline CLI (supports `--provider claude\|gemini\|openai\|fallback`). |
| `npm run test:fi` | `playwright test --config=playwright.fault-injection.config.ts` | Runs controlled fault-injection exercises (`FI-01` and `FI-02`). |
| `npm run report` | `playwright show-report` | Opens the interactive Playwright HTML report locally. |

### Test Tags
- `@smoke` — Critical path smoke subset (used for 3-run repeatability gate)
- `@P0`, `@P1`, `@P2` — Risk priority tiers
- `@auth`, `@products`, `@cart`, `@checkout`, `@eng`, `@api`, `@integration`, `@generated` — Functional domain tags
- `@negative`, `@edge` — Negative and boundary-value test coverage
- `@REQ-AE-*`, `@AE-01`..`@AE-24` — Bidirectional traceability tags

---

## 6. Test Suite Inventory

| Layer / Directory | Spec File | Tests | Scenarios Covered |
| :--- | :--- | :---: | :--- |
| **UI — Auth (`AUTH`)** | `tests/ui/auth.spec.ts` | 4 | `AE-01` (P0), `AE-02` (P0), `AE-03` (P0), `AE-04` (P1) |
| **UI — Catalog & Reviews (`PROD`/`ENG`)** | `tests/ui/product.spec.ts` | 7 | `AE-06` (P0), `AE-07` (P0), `AE-08` ×2 (P1), `AE-09` (P1), `AE-10` (P1), `AE-18` (P1) |
| **UI — Cart (`CART`)** | `tests/ui/cart.spec.ts` | 6 | `AE-11` (P0), `AE-12` ×2 (P0/Edge), `AE-13` ×2 (P0/Edge), `AE-14` (P0) |
| **UI — Flagship Checkout (`CHECK`)** | `tests/ui/checkout.spec.ts` | 2 | `AE-15` (P0), `AE-16` (P0), `AE-17` (P1) + Guest Checkout Gate |
| **Cross-Layer (`INT`)** | `tests/integration/integration.spec.ts` | 2 | `AE-24` (P1): UI vs. `GET /api/productsList` & `GET /api/brandsList` |
| **Agent-Generated UI (`CART`/`ENG`)** | `tests/generated/*.spec.ts` | 6 | Blue Top cart flow (3) + `AE-20` Newsletter positive/negative/boundary (3) |
| **Backend REST API (`API`)** | `tests/api/api.spec.ts` | 6 (20+ checks) | `AE-05`, `AE-06/07/08`, `AE-22` (CRUD), `AE-23` (HTTP methods) |
| **Unit & Governance Suites** | `tests/rca/`, `tests/agents/`, `tests/ci/` | 72 | RCA Classifier (24), Repair Agent (9), Quality Agent (25), Claude Provider (5), CI Summary (9) |
| **Controlled Fault Injection** | `tools/fault-injection/*.spec.ts` | 2 | `FI-01` (`TEST_SCRIPT_DEFECT`), `FI-02` (`ENVIRONMENT_OR_NETWORK`) |

---

## 7. CI/CD Pipeline (`.github/workflows/playwright.yml`)

- **Triggers**: Daily at **05:00 Asia/Karachi** (`cron: '0 0 * * *'`), `push` (`main`, `master`), `pull_request` (`main`, `master`), and manual `workflow_dispatch`.
- **Security**: Least-privilege `permissions: contents: read`; secrets withheld from untrusted fork PRs; sensitive tokens redacted before reporting.
- **Reports & Artifacts**:
  - **Zero-Download Job Summary** (`$GITHUB_STEP_SUMMARY`): KPI metrics, Failed Test Cases list, expandable Error Details, Stack Traces, Retry History, Competing Hypotheses, and RCA Recommendations.
  - **GitHub Actions `::error` Annotations** on failing lines.
  - **Machine-Readable & Interactive Artifacts**: `playwright-report/` (HTML), `test-results/` (traces, screenshots, videos), `reports/rca/*.json`, `reports/playwright-results.json`, `reports/junit-results.xml`.
  - **Resend Email Notification**: Executive KPI scorecard + failure breakdown linking directly to the GitHub Actions run Summary page.

---

## 8. Known Limitations & Transparent Notes

1. **Deferred Stretch UI Scenarios**: `AE-19` (Contact Us file upload) and `AE-21` (Recommended Items carousel) are documented in [docs/test-scenarios.md](docs/test-scenarios.md) and [docs/traceability.md](docs/traceability.md) as non-P0 stretch candidates.
2. **Live LLM API Verification**: `ClaudeProvider`, `GeminiProvider`, and `OpenAIProvider` are implemented and unit-tested with mocked HTTP responses; live cloud LLM enrichment activates automatically once `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY` is provided via environment/CI secrets.
3. **Public SUT Variability**: `automationexercise.com` is a shared public practice website; occasional transient HTTP 503 or latency spikes are mitigated via `domcontentloaded` waits, targeted ad-blocking, single-worker CI execution, and bounded retries (`retries: 2` in CI).

---

## 9. Documentation Links

- [docs/traceability.md](docs/traceability.md) — Test strategy, risk matrix, and complete 24-scenario `AE-01`–`AE-24` traceability matrix
- [docs/test-scenarios.md](docs/test-scenarios.md) — Detailed 24-scenario test design catalogue
- [docs/architecture.md](docs/architecture.md) — Multi-agent architecture, contracts, and state machine
- [docs/ai-artifacts.md](docs/ai-artifacts.md) — AI skills, governance pack, and 5 documented human interventions (`docs/ai-artifacts.pdf`)
- [docs/fault-injection-evidence.md](docs/fault-injection-evidence.md) — Controlled fault-injection exercises (`FI-01`, `FI-02`), before/after commit IDs, Agent 5 repair proposals, and genuine non-product failure triage
- [docs/security.md](docs/security.md) — Prompt-injection defenses and data redaction policy
- [reports/quality-summary.md](reports/quality-summary.md) — Executive quality scorecard and 3-run repeatability evidence
- [HANDOVER.md](HANDOVER.md) — Detailed technical handover documentation
