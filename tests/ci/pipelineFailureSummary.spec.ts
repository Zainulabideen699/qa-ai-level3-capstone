import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { RcaRunReport, RcaFailureRecord } from '../../tools/rca/rcaReporter';
import {
  buildPipelineStepSummary,
  buildGitHubAnnotations,
  buildConsoleFailureDigest,
  findRcaReportFile,
  cleanDiagnosticText,
  makeCodeFence,
  toWorkspaceRelativePath,
  runPipelineFailureSummary,
} from '../../tools/ci/pipelineFailureSummary';

function createSampleFailure(overrides: Partial<RcaFailureRecord> = {}): RcaFailureRecord {
  return {
    testId: 'TC-AE-AUTH-002',
    testTitle: 'TC-AE-AUTH-002: User login with valid credentials and subsequent logout',
    fullTitle:
      'Google Chrome > ui/auth.spec.ts > Authentication Tests > TC-AE-AUTH-002: User login with valid credentials and subsequent logout',
    testSourceLocation: {
      file: '/home/runner/work/qa-ai-level3/qa-ai-level3/tests/ui/auth.spec.ts',
      line: 18,
      column: 3,
    },
    failureLocation: {
      file: '/home/runner/work/qa-ai-level3/qa-ai-level3/tests/ui/auth.spec.ts',
      line: 33,
      column: 12,
    },
    retry: 2,
    durationMs: 13153,
    status: 'failed',
    finalOutcome: 'failed',
    originalError: {
      message:
        'TimeoutError: locator.click: Timeout 4000ms exceeded.\nCall log:\n\u001b[2m  - waiting for locator(\'button[data-qa="btn-login-submit-v2"]\')\u001b[22m\nAuthorization: Bearer super-secret-token-123',
      stack:
        'TimeoutError: locator.click: Timeout 4000ms exceeded.\n    at /home/runner/work/qa-ai-level3/qa-ai-level3/tests/ui/auth.spec.ts:33:12',
    },
    rca: {
      testId: 'TC-AE-AUTH-002',
      category: 'LOCATOR_OR_UI_CHANGE',
      confidence: 0.85,
      classificationSource: 'DETERMINISTIC',
      explanation: 'Locator timed out waiting for button[data-qa="btn-login-submit-v2"].',
      evidence: {
        matchedRule: 'RULE_P3_LOCATOR_TIMEOUT',
        errorMessage: 'TimeoutError: locator.click: Timeout 4000ms exceeded.',
      },
      recommendedAction: 'Inspect DOM selector for login submit button in LoginPage.ts.',
      requiresHumanApproval: false,
      timestamp: '2026-11-30T05:00:00.000Z',
    },
    attempts: [
      {
        retry: 0,
        errorMessage: 'TimeoutError: Attempt 1 timed out waiting for login button',
        durationMs: 12100,
        timestamp: '2026-11-30T04:59:30.000Z',
      },
      {
        retry: 1,
        errorMessage: 'TimeoutError: Retry 1 timed out waiting for login button',
        durationMs: 13153,
        timestamp: '2026-11-30T04:59:50.000Z',
      },
    ],
    ...overrides,
  };
}

function createSampleReport(overrides: Partial<RcaRunReport> = {}): RcaRunReport {
  return {
    schemaVersion: '1.0.0',
    executionId: 'gh-12345-1',
    generatedAt: '2026-11-30T05:00:00.000Z',
    runSummary: {
      totalTests: 25,
      passed: 23,
      failed: 2,
      skipped: 0,
      flaky: 0,
      durationMs: 92400,
      status: 'failed',
    },
    failures: [
      createSampleFailure(),
      createSampleFailure({
        testId: 'TC-AE-CART-004',
        testTitle: 'TC-AE-CART-004: Remove product from cart & verify subtotal | edge <case>',
        failureLocation: {
          file: 'D:\\Playwright\\qa-ai-level3\\tests\\ui\\cart.spec.ts',
          line: 88,
          column: 5,
        },
        originalError: {
          message: 'expect(received).toBe(expected)\nExpected: 500\nReceived: 1000\n```code fence test```',
          stack: 'Error: expect(received).toBe(expected)\n    at tests/ui/cart.spec.ts:88:5',
        },
        rca: {
          testId: 'TC-AE-CART-004',
          category: 'PRODUCT_DEFECT',
          confidence: 0.9,
          classificationSource: 'DETERMINISTIC',
          explanation: 'Cart subtotal did not update after item removal.',
          evidence: {
            matchedRule: 'RULE_P1_ASSERTION_VALUE_MISMATCH',
            errorMessage: 'Expected: 500, Received: 1000',
          },
          recommendedAction: 'File bug against cart subtotal calculation.',
          requiresHumanApproval: true,
          timestamp: '2026-11-30T05:00:00.000Z',
        },
        attempts: [
          {
            retry: 0,
            errorMessage: 'Expected: 500, Received: 1000',
            durationMs: 6200,
            timestamp: '2026-11-30T04:59:55.000Z',
          },
        ],
      }),
    ],
    ...overrides,
  };
}

test.describe('Pipeline Failure Summary Generator (Zero-Download CI Visibility)', () => {
  test('TC-VAL-CI-001: Renders failed test cases list table and full ANSI-free redacted error details', () => {
    const report = createSampleReport();
    const md = buildPipelineStepSummary(report, undefined, {
      branch: 'master',
      commitSha: 'abcdef1234567890',
      runNumber: '42',
      eventName: 'push',
      executionId: 'gh-12345-1',
      workspaceRoot: '/home/runner/work/qa-ai-level3/qa-ai-level3',
    });

    // Header and KPI overview
    expect(md).toContain('🔴 Playwright Pipeline Report — 2 Failed Test Cases');
    expect(md).toContain('| **25** | 🟢 **23** | 0 | 🔴 **2** | 0 | **92.0%** | 1m 32.4s |');

    // List of failed test cases
    expect(md).toContain('### ❌ Failed Test Cases (2)');
    expect(md).toContain('`TC-AE-AUTH-002`');
    expect(md).toContain('`TC-AE-CART-004`');
    expect(md).toContain('`tests/ui/auth.spec.ts:33`');
    expect(md).toContain('`tests/ui/cart.spec.ts:88`');
    expect(md).toContain('`LOCATOR_OR_UI_CHANGE`');
    expect(md).toContain('`PRODUCT_DEFECT`');

    // Pipe escaped in table cell, HTML escaped in <summary>
    expect(md).toContain('verify subtotal \\| edge <case>');
    expect(md).toContain('edge &lt;case&gt;');

    // Detailed error sections expanded automatically for <= 5 failures
    expect(md).toContain('### 🔍 Failure Error Details');
    expect(md).toContain('<details open>');
    expect(md).toContain('**Error Message:**');
    expect(md).toContain('TimeoutError: locator.click: Timeout 4000ms exceeded.');
    expect(md).toContain('waiting for locator(\'button[data-qa="btn-login-submit-v2"]\')');

    // ANSI escape codes stripped & secrets redacted
    expect(md).not.toContain('\u001b[');
    expect(md).not.toContain('super-secret-token-123');
    expect(md).toContain('[REDACTED_TOKEN]');

    // Safe 4-backtick code fence used when error contains triple backticks
    expect(md).toContain('````text\nexpect(received).toBe(expected)');

    // Retry attempt history included for multi-attempt failure
    expect(md).toContain('Retry Attempt History (2 failed attempts)');
    expect(md).toContain('Attempt 1');
    expect(md).toContain('Retry 1');

    // Stack trace collapsible section included
    expect(md).toContain('<summary>Stack Trace</summary>');
  });

  test('TC-VAL-CI-002: Collapses detail blocks by default when failures exceed openDetailsThreshold', () => {
    const failures = Array.from({ length: 6 }, (_, i) =>
      createSampleFailure({
        testId: `TC-FAIL-00${i + 1}`,
        testTitle: `Failure Case ${i + 1}`,
      })
    );
    const report = createSampleReport({
      runSummary: {
        totalTests: 10,
        passed: 4,
        failed: 6,
        skipped: 0,
        flaky: 0,
        durationMs: 30000,
        status: 'failed',
      },
      failures,
    });

    const md = buildPipelineStepSummary(report, undefined, {}, { openDetailsThreshold: 5 });

    expect(md).toContain('### ❌ Failed Test Cases (6)');
    expect(md).not.toContain('<details open>');
    expect(md).toContain('<details>\n<summary><strong>❌ #1 · <code>TC-FAIL-001</code>');
    expect(md).toContain('<details>\n<summary><strong>❌ #6 · <code>TC-FAIL-006</code>');
  });

  test('TC-VAL-CI-003: Renders clean passing banner and flaky recovery diagnostics when 0 permanent failures', () => {
    const flakyItem = createSampleFailure({
      testId: 'TC-AE-PROD-001',
      testTitle: 'TC-AE-PROD-001: Browse product catalog',
      status: 'flaky',
      finalOutcome: 'flaky',
      resolvedOnRetry: { retry: 1, durationMs: 4200 },
    });

    const report = createSampleReport({
      runSummary: {
        totalTests: 25,
        passed: 24,
        failed: 0,
        skipped: 0,
        flaky: 1,
        durationMs: 65000,
        status: 'passed',
      },
      failures: [],
      flaky: [flakyItem],
    });

    const md = buildPipelineStepSummary(report);

    expect(md).toContain('🟡 Playwright Pipeline Report — All Passed (1 Flaky Recovered on Retry)');
    expect(md).toContain('Zero Permanent Failures');
    expect(md).toContain('Flaky Test Cases Recovered on Retry (1)');
    expect(md).toContain('`TC-AE-PROD-001`');
    expect(md).toContain('Retry 1 (4.2s)');
    expect(md).not.toContain('### ❌ Failed Test Cases');
  });

  test('TC-VAL-CI-004: Renders fallback failure summary when no RCA report was generated', () => {
    const md = buildPipelineStepSummary(undefined, undefined, {
      branch: 'master',
      executionId: 'gh-999-1',
      testOutcome: 'failure',
    });

    expect(md).toContain('🔴 Playwright Pipeline Execution Failed (No RCA Report Generated)');
    expect(md).toContain('`gh-999-1`');
    expect(md).toContain('Run Playwright tests');
  });

  test('TC-VAL-CI-005: Enforces byte-size budget safely under GitHub 1 MB step summary limit', () => {
    const hugeFailures = Array.from({ length: 15 }, (_, i) =>
      createSampleFailure({
        testId: `TC-HUGE-${i + 1}`,
        testTitle: `Large Failure ${i + 1}`,
        originalError: {
          message: `Error #${i + 1}: ${'X'.repeat(3000)}`,
          stack: `Stack #${i + 1}: ${'Y'.repeat(3000)}`,
        },
      })
    );
    const report = createSampleReport({
      runSummary: {
        totalTests: 15,
        passed: 0,
        failed: 15,
        skipped: 0,
        flaky: 0,
        durationMs: 50000,
        status: 'failed',
      },
      failures: hugeFailures,
    });

    const maxBytes = 8000;
    const md = buildPipelineStepSummary(report, undefined, {}, { maxSummaryBytes: maxBytes });

    // Full list table of all 15 tests is preserved, and truncation notice appears cleanly
    expect(md).toContain('### ❌ Failed Test Cases (15)');
    expect(md).toContain('`TC-HUGE-15`');
    expect(md).toContain('Output Truncated');
    expect(Buffer.byteLength(md, 'utf8')).toBeLessThanOrEqual(maxBytes);
  });

  test('TC-VAL-CI-006: Emits properly escaped GitHub Actions ::error workflow annotations', () => {
    const report = createSampleReport();
    const annotations = buildGitHubAnnotations(
      report,
      '/home/runner/work/qa-ai-level3/qa-ai-level3'
    );

    expect(annotations).toHaveLength(2);
    expect(annotations[0]).toContain(
      '::error file=tests/ui/auth.spec.ts,line=33,col=12,title=TC-AE-AUTH-002%3A'
    );
    expect(annotations[0]).toContain('TimeoutError: locator.click: Timeout 4000ms exceeded.');
    expect(annotations[1]).toContain('::error file=tests/ui/cart.spec.ts,line=88,col=5');
  });

  test('TC-VAL-CI-007: Strictly correlates executionId and refuses to return stale RCA reports', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-ci-summary-'));
    try {
      const stalePath = path.join(tmpDir, 'rca-report-old-run.json');
      const targetPath = path.join(tmpDir, 'rca-report-gh-777-1.json');

      fs.writeFileSync(
        stalePath,
        JSON.stringify(createSampleReport({ executionId: 'old-run' })),
        'utf8'
      );
      fs.writeFileSync(
        targetPath,
        JSON.stringify(createSampleReport({ executionId: 'gh-777-1' })),
        'utf8'
      );

      // Exact match succeeds
      expect(findRcaReportFile({ rcaDir: tmpDir, executionId: 'gh-777-1' })).toBe(targetPath);

      // Missing executionId must return undefined, NOT the stale report
      expect(findRcaReportFile({ rcaDir: tmpDir, executionId: 'gh-888-1' })).toBeUndefined();

      // Without executionId, returns most recent report
      expect(findRcaReportFile({ rcaDir: tmpDir })).toBeDefined();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('TC-VAL-CI-008: End-to-end CLI writes summary to GITHUB_STEP_SUMMARY and preview file', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-ci-e2e-'));
    try {
      const reportFile = path.join(tmpDir, 'rca-report-gh-555-1.json');
      const summaryFile = path.join(tmpDir, 'step-summary.md');
      const previewFile = path.join(tmpDir, 'preview.md');

      fs.writeFileSync(reportFile, JSON.stringify(createSampleReport()), 'utf8');

      await runPipelineFailureSummary([
        '--report',
        reportFile,
        '--summary-file',
        summaryFile,
        '--out',
        previewFile,
        '--no-ai',
      ]);

      expect(fs.existsSync(summaryFile)).toBe(true);
      expect(fs.existsSync(previewFile)).toBe(true);

      const content = fs.readFileSync(summaryFile, 'utf8');
      expect(content).toContain('### ❌ Failed Test Cases (2)');
      expect(content).toContain('### 🔍 Failure Error Details');
      expect(content).toContain('TC-AE-AUTH-002');
      expect(content).toContain('TC-AE-CART-004');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('TC-VAL-CI-009: Helper utilities handle paths, ANSI, secrets, code fences, and console digest cleanly', () => {
    expect(
      toWorkspaceRelativePath(
        'D:\\Playwright\\qa-ai-level3\\tests\\ui\\auth.spec.ts',
        'D:\\Playwright\\qa-ai-level3'
      )
    ).toBe('tests/ui/auth.spec.ts');

    const cleaned = cleanDiagnosticText('\u001b[31mpassword=mysecret123\u001b[0m');
    expect(cleaned).not.toContain('\u001b');
    expect(cleaned).not.toContain('mysecret123');
    expect(cleaned).toContain('[REDACTED]');

    expect(makeCodeFence('contains ``` ticks', 'text').startsWith('````text\n')).toBe(true);

    const digest = buildConsoleFailureDigest(createSampleReport());
    expect(digest).toContain('FAILED TEST CASES (2):');
    expect(digest).toContain('FAILURE ERROR DETAILS:');
    expect(digest).toContain('[TC-AE-AUTH-002]');
  });
});
