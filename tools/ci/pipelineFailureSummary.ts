import * as fs from 'fs';
import * as path from 'path';
import type { RcaRunReport, RcaFailureRecord } from '../rca/rcaReporter';
import type { RcaAnalysisOutput, RcaAnalysisItem } from '../../src/agents/types';
import { RcaAgent } from '../agents/rcaAgent';
import { ProviderFactory } from '../../src/agents/providers/providerFactory';

export interface PipelineSummaryContext {
  branch?: string;
  commitSha?: string;
  runNumber?: string;
  runId?: string;
  repository?: string;
  serverUrl?: string;
  eventName?: string;
  testOutcome?: string;
  executionId?: string;
  reportFilename?: string;
  workspaceRoot?: string;
  generatedAt?: string;
}

export interface SummaryRenderOptions {
  /** Maximum byte size for GitHub Step Summary (GitHub limit is 1 MB; default 850 KB for safety). */
  maxSummaryBytes?: number;
  /** Auto-expand failure <details> blocks when failure count is at or below this threshold (default 5). */
  openDetailsThreshold?: number;
  /** Maximum character length for individual error message blocks (default 4000). */
  maxErrorMessageChars?: number;
  /** Maximum character length for individual stack trace blocks (default 3500). */
  maxStackTraceChars?: number;
}

export interface FindReportOptions {
  rcaDir: string;
  executionId?: string;
  reportPath?: string;
}

const ANSI_ESCAPE_REGEX =
  // eslint-disable-next-line no-control-regex
  /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;

const DEFAULT_MAX_SUMMARY_BYTES = 850_000;
const DEFAULT_OPEN_DETAILS_THRESHOLD = 5;
const DEFAULT_MAX_ERROR_CHARS = 4000;
const DEFAULT_MAX_STACK_CHARS = 3500;
const MAX_GITHUB_ANNOTATIONS = 10;

/**
 * Strip terminal ANSI color/formatting escape sequences.
 */
export function stripAnsi(input: string): string {
  if (!input) return '';
  return input.replace(ANSI_ESCAPE_REGEX, '');
}

/**
 * Clean diagnostic text for safe display: strip ANSI codes, redact secrets/tokens,
 * normalize line endings, and safely bound length.
 */
export function cleanDiagnosticText(input: string | undefined, maxLength?: number): string {
  if (!input) return '';
  const stripped = stripAnsi(input);
  const redacted = RcaAgent.redactSensitiveData(stripped);
  const normalized = redacted.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (maxLength && normalized.length > maxLength) {
    return `${normalized.slice(0, maxLength).trimEnd()}\n... [truncated ${normalized.length - maxLength} characters]`;
  }
  return normalized;
}

/**
 * Escape text for safe inclusion inside Markdown table cells.
 */
export function escapeMarkdownTableCell(input: string): string {
  return input
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Escape HTML special characters for safe rendering inside <summary> and HTML elements.
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Create a Markdown fenced code block with a fence length guaranteed not to collide
 * with any backtick sequence inside the content.
 */
export function makeCodeFence(content: string, lang = 'text'): string {
  const matches = content.match(/`+/g);
  const maxTicks = matches ? Math.max(...matches.map(m => m.length)) : 0;
  const fence = '`'.repeat(Math.max(3, maxTicks + 1));
  return `${fence}${lang}\n${content}\n${fence}`;
}

/**
 * Format duration in milliseconds to a compact human-readable string.
 */
export function formatDuration(ms: number | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    return 'N/A';
  }
  if (ms < 1000) {
    return `${Math.round(ms)}ms`;
  }
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) {
    return `${totalSeconds.toFixed(1)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds - minutes * 60;
  return `${minutes}m ${remainingSeconds.toFixed(1)}s`;
}

/**
 * Convert an absolute file path (POSIX or Windows) into a clean repository-relative path.
 */
export function toWorkspaceRelativePath(
  filePath: string | undefined,
  workspaceRoot: string = process.cwd()
): string {
  if (!filePath) return '';
  const normalizedFile = filePath.replace(/\\/g, '/');
  const normalizedRoot = workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '');

  // Direct prefix match (case-insensitive for Windows paths)
  if (
    normalizedRoot.length > 0 &&
    normalizedFile.toLowerCase().startsWith(`${normalizedRoot.toLowerCase()}/`)
  ) {
    return normalizedFile.slice(normalizedRoot.length + 1);
  }

  // Fallback for paths captured from another workspace root (e.g. local Windows vs Linux runner)
  const knownMarkers = ['/tests/', '/src/', '/tools/', '/scripts/'];
  for (const marker of knownMarkers) {
    const idx = normalizedFile.toLowerCase().lastIndexOf(marker);
    if (idx >= 0) {
      return normalizedFile.slice(idx + 1);
    }
  }

  return normalizedFile;
}

/**
 * Extract a concise single-line headline from a multiline error message.
 */
export function extractErrorHeadline(message: string | undefined, maxLength = 220): string {
  const cleaned = cleanDiagnosticText(message);
  if (!cleaned) return 'Test failed without an explicit error message';
  const firstLine =
    cleaned
      .split('\n')
      .map(line => line.trim())
      .find(line => line.length > 0) || cleaned;
  if (firstLine.length > maxLength) {
    return `${firstLine.slice(0, maxLength - 3)}...`;
  }
  return firstLine;
}

/**
 * Remove a redundant leading `<testId>:` or `<testId> -` prefix from testTitle
 * when testId is already displayed alongside it.
 */
export function formatDisplayTitle(testTitle: string, testId: string): string {
  const trimmed = (testTitle || '').trim();
  if (!trimmed || !testId) return trimmed || testId || 'Unnamed Test';
  const escapedId = testId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripped = trimmed.replace(new RegExp(`^${escapedId}\\s*[:\\-–—]\\s*`, 'i'), '').trim();
  return stripped.length > 0 ? stripped : trimmed;
}

/**
 * Clean leading `> ` artifacts from Playwright's root-suite titlePath join.
 */
function formatFullTitle(fullTitle: string | undefined, fallbackTitle: string): string {
  const raw = (fullTitle || fallbackTitle || '').trim();
  return raw.replace(/^(?:>\s*)+/, '').trim() || fallbackTitle;
}

/**
 * Format a location record into `relative/path.ts:line` (or `relative/path.ts:line:col`).
 */
function formatLocation(
  loc: { file: string; line?: number; column?: number } | undefined,
  workspaceRoot: string,
  includeColumn = false
): string {
  if (!loc || !loc.file) return 'N/A';
  const rel = toWorkspaceRelativePath(loc.file, workspaceRoot);
  if (typeof loc.line === 'number') {
    if (includeColumn && typeof loc.column === 'number') {
      return `${rel}:${loc.line}:${loc.column}`;
    }
    return `${rel}:${loc.line}`;
  }
  return rel;
}

/**
 * Locate the RCA JSON report file for the target execution.
 *
 * When `executionId` is provided, strictly matches reports belonging to that exact
 * execution ID so stale committed reports in `reports/rca/` are never misread.
 */
export function findRcaReportFile(options: FindReportOptions): string | undefined {
  const { rcaDir, executionId, reportPath } = options;

  if (reportPath) {
    const resolved = path.resolve(reportPath);
    return fs.existsSync(resolved) ? resolved : undefined;
  }

  if (!fs.existsSync(rcaDir)) {
    return undefined;
  }

  if (executionId) {
    const exactFile = path.join(rcaDir, `rca-report-${executionId}.json`);
    if (fs.existsSync(exactFile)) {
      return exactFile;
    }

    const candidates = fs
      .readdirSync(rcaDir)
      .filter(f => f.startsWith(`rca-report-${executionId}`) && f.endsWith('.json'))
      .map(f => path.join(rcaDir, f));

    candidates.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);

    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as Partial<RcaRunReport>;
        if (parsed.executionId === executionId) {
          return candidate;
        }
      } catch {
        // Ignore invalid JSON files
      }
    }

    // Strict correlation: do not fall back to an unrelated older report
    return undefined;
  }

  const files = fs
    .readdirSync(rcaDir)
    .filter(f => f.startsWith('rca-report-') && f.endsWith('.json'))
    .map(f => path.join(rcaDir, f));

  if (files.length === 0) {
    return undefined;
  }

  files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return files[0];
}

/**
 * Escape values for GitHub Actions workflow commands (`::error ...::...`).
 */
function escapeWorkflowCommandData(value: string): string {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function escapeWorkflowCommandProperty(value: string): string {
  return escapeWorkflowCommandData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

/**
 * Build native GitHub Actions `::error` annotation lines for failed tests
 * so failures also surface directly in the GitHub Actions Annotations panel and PR diffs.
 */
export function buildGitHubAnnotations(
  report: RcaRunReport,
  workspaceRoot: string = process.cwd(),
  maxAnnotations: number = MAX_GITHUB_ANNOTATIONS
): string[] {
  const failures = report.failures || [];
  if (failures.length === 0) return [];

  const annotations: string[] = [];
  const subset = failures.slice(0, maxAnnotations);

  for (const failure of subset) {
    const loc = failure.failureLocation || failure.testSourceLocation;
    const relFile = loc ? toWorkspaceRelativePath(loc.file, workspaceRoot) : '';
    const line = loc?.line;
    const col = loc?.column;
    const category = failure.rca?.category || 'UNKNOWN';
    const displayTitle = formatDisplayTitle(failure.testTitle, failure.testId);
    const title = `${failure.testId}: ${displayTitle} [${category}]`;
    const headline = extractErrorHeadline(failure.originalError?.message, 400);

    const props: string[] = [];
    if (relFile) props.push(`file=${escapeWorkflowCommandProperty(relFile)}`);
    if (typeof line === 'number') props.push(`line=${line}`);
    if (typeof col === 'number') props.push(`col=${col}`);
    props.push(`title=${escapeWorkflowCommandProperty(title)}`);

    annotations.push(`::error ${props.join(',')}::${escapeWorkflowCommandData(headline)}`);
  }

  return annotations;
}

/**
 * Build a concise, readable console log digest of failed test cases and error details.
 */
export function buildConsoleFailureDigest(
  report: RcaRunReport,
  workspaceRoot: string = process.cwd()
): string {
  const summary = report.runSummary;
  const failures = report.failures || [];
  const flaky = report.flaky || [];

  const lines: string[] = [];
  lines.push('========================================================================');
  lines.push(' PLAYWRIGHT PIPELINE EXECUTION & FAILURE SUMMARY');
  lines.push('========================================================================');
  lines.push(
    ` Total: ${summary.totalTests} | Passed: ${summary.passed} | Flaky: ${flaky.length} | Failed: ${failures.length} | Skipped: ${summary.skipped} | Duration: ${formatDuration(summary.durationMs)}`
  );

  if (failures.length === 0) {
    lines.push(' Status: ALL TESTS PASSED (0 permanent failures)');
    lines.push('========================================================================');
    return lines.join('\n');
  }

  lines.push('');
  lines.push(` FAILED TEST CASES (${failures.length}):`);
  failures.forEach((f, idx) => {
    const loc = formatLocation(f.failureLocation || f.testSourceLocation, workspaceRoot);
    const cat = f.rca?.category || 'UNKNOWN';
    const displayTitle = formatDisplayTitle(f.testTitle, f.testId);
    lines.push(`  ${idx + 1}. [${f.testId}] ${displayTitle} (${cat}) @ ${loc}`);
  });

  lines.push('');
  lines.push(' FAILURE ERROR DETAILS:');
  failures.forEach((f, idx) => {
    const loc = formatLocation(f.failureLocation || f.testSourceLocation, workspaceRoot, true);
    const errMsg = cleanDiagnosticText(f.originalError?.message, 1000);
    const displayTitle = formatDisplayTitle(f.testTitle, f.testId);
    lines.push('------------------------------------------------------------------------');
    lines.push(` #${idx + 1} ${f.testId} — ${displayTitle}`);
    lines.push(` Location: ${loc} | Category: ${f.rca?.category || 'UNKNOWN'} (${Math.round((f.rca?.confidence ?? 0) * 100)}%)`);
    lines.push(` Error:\n${errMsg}`);
  });
  lines.push('========================================================================');

  return lines.join('\n');
}

/**
 * Build a rich GitHub-Flavored Markdown summary for `$GITHUB_STEP_SUMMARY`.
 *
 * Displays:
 * 1. Executive run overview & KPI table
 * 2. Scannable list of all failed test cases (table)
 * 3. Full error details per failed test case (error message, stack trace, retry history, RCA)
 * 4. Optional flaky test recovery diagnostics
 */
export function buildPipelineStepSummary(
  report: RcaRunReport | undefined,
  analysis?: RcaAnalysisOutput,
  context: PipelineSummaryContext = {},
  options: SummaryRenderOptions = {}
): string {
  const maxSummaryBytes = options.maxSummaryBytes ?? DEFAULT_MAX_SUMMARY_BYTES;
  const openDetailsThreshold = options.openDetailsThreshold ?? DEFAULT_OPEN_DETAILS_THRESHOLD;
  const maxErrorChars = options.maxErrorMessageChars ?? DEFAULT_MAX_ERROR_CHARS;
  const maxStackChars = options.maxStackTraceChars ?? DEFAULT_MAX_STACK_CHARS;
  const workspaceRoot = context.workspaceRoot || process.cwd();

  const metaParts: string[] = [];
  if (context.branch) metaParts.push(`**Branch:** \`${context.branch}\``);
  if (context.commitSha) metaParts.push(`**Commit:** \`${context.commitSha.slice(0, 7)}\``);
  if (context.runNumber) metaParts.push(`**Run:** #${context.runNumber}`);
  if (context.eventName) metaParts.push(`**Trigger:** \`${context.eventName}\``);
  if (context.executionId) metaParts.push(`**Execution ID:** \`${context.executionId}\``);
  const metaLine = metaParts.length > 0 ? `${metaParts.join(' · ')}\n\n` : '';

  // Handle missing RCA report (e.g. Playwright crashed before reporter finished)
  if (!report) {
    const failedOutcome = (context.testOutcome || '').toLowerCase() === 'failure';
    const heading = failedOutcome
      ? '## 🔴 Playwright Pipeline Execution Failed (No RCA Report Generated)'
      : '## ⚠️ Playwright Pipeline Summary Unavailable';
    const detail = failedOutcome
      ? 'The Playwright test step failed before the custom RCA reporter could write a report for this run (for example, a configuration, compilation, or browser startup error). Open the **Run Playwright tests** step log above to inspect the runner error.'
      : 'No Playwright RCA report matching this execution was found in `reports/rca/`.';

    return `${heading}\n\n${metaLine}> ${detail}\n`;
  }

  const summary = report.runSummary;
  const failures = report.failures || [];
  const flaky = report.flaky || [];
  const totalTests = summary.totalTests ?? 0;
  const passedCount = summary.passed ?? 0;
  const failedCount = failures.length || summary.failed || 0;
  const flakyCount = flaky.length || summary.flaky || 0;
  const skippedCount = summary.skipped ?? 0;
  const effectivePassed = passedCount + flakyCount;
  const passRate = totalTests > 0 ? `${((effectivePassed / totalTests) * 100).toFixed(1)}%` : 'N/A';

  // Map enriched RcaAgent analyses by testId + testTitle for fast lookup
  const analysisByKey = new Map<string, RcaAnalysisItem>();
  const analysisById = new Map<string, RcaAnalysisItem>();
  if (analysis?.analyses) {
    for (const item of analysis.analyses) {
      analysisByKey.set(`${item.testId}::${item.testTitle}`, item);
      if (!analysisById.has(item.testId)) {
        analysisById.set(item.testId, item);
      }
    }
  }

  const parts: string[] = [];

  // 1. Hero Header
  if (failedCount > 0) {
    parts.push(
      `## 🔴 Playwright Pipeline Report — ${failedCount} Failed Test Case${failedCount === 1 ? '' : 's'}`
    );
  } else if (flakyCount > 0) {
    parts.push(
      `## 🟡 Playwright Pipeline Report — All Passed (${flakyCount} Flaky Recovered on Retry)`
    );
  } else {
    parts.push('## 🟢 Playwright Pipeline Report — All Tests Passed');
  }

  parts.push('');
  if (metaLine) {
    parts.push(metaLine.trimEnd());
    parts.push('');
  }

  // 2. KPI Overview Table
  parts.push('| Total Tests | Passed (First-Pass) | Flaky (Recovered) | Failed | Skipped | Resolved Pass Rate | Duration |');
  parts.push('| :---: | :---: | :---: | :---: | :---: | :---: | :---: |');
  parts.push(
    `| **${totalTests}** | 🟢 **${passedCount}** | ${flakyCount > 0 ? `🟡 **${flakyCount}**` : '0'} | ${failedCount > 0 ? `🔴 **${failedCount}**` : '0'} | ${skippedCount} | **${passRate}** | ${formatDuration(summary.durationMs)} |`
  );
  parts.push('');

  // 3. Failed Test Cases List Table + Detailed Error Sections
  if (failures.length > 0) {
    parts.push(`### ❌ Failed Test Cases (${failures.length})`);
    parts.push('');
    parts.push('| # | Test ID | Test Case | Failure Location | RCA Category | Confidence | Attempts | Duration |');
    parts.push('| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :---: |');

    failures.forEach((failure, idx) => {
      const analysisItem =
        analysisByKey.get(`${failure.testId}::${failure.testTitle}`) ||
        analysisById.get(failure.testId);
      const category = analysisItem?.effectiveCategory || failure.rca?.category || 'UNKNOWN';
      const confidence = Math.round(
        (analysisItem?.effectiveConfidence ?? failure.rca?.confidence ?? 0) * 100
      );
      const locStr = formatLocation(
        failure.failureLocation || failure.testSourceLocation,
        workspaceRoot
      );
      const attemptCount = failure.attempts?.length || (failure.retry ?? 0) + 1;
      const displayTitle = formatDisplayTitle(failure.testTitle, failure.testId);

      parts.push(
        `| **${idx + 1}** | \`${escapeMarkdownTableCell(failure.testId)}\` | ${escapeMarkdownTableCell(displayTitle)} | \`${escapeMarkdownTableCell(locStr)}\` | \`${category}\` | ${confidence}% | ${attemptCount} | ${formatDuration(failure.durationMs)} |`
      );
    });

    parts.push('');
    parts.push('### 🔍 Failure Error Details');
    parts.push('');

    const headerAndListContent = parts.join('\n');
    const detailBlocks: string[] = [];
    const openAttr = failures.length <= openDetailsThreshold ? ' open' : '';

    failures.forEach((failure, idx) => {
      const analysisItem =
        analysisByKey.get(`${failure.testId}::${failure.testTitle}`) ||
        analysisById.get(failure.testId);
      detailBlocks.push(
        renderFailureDetailBlock(
          failure,
          idx + 1,
          analysisItem,
          workspaceRoot,
          openAttr,
          maxErrorChars,
          maxStackChars
        )
      );
    });

    // Assemble while strictly respecting GitHub's 1 MB Step Summary limit
    const footerParts = buildFlakyAndFooterSections(flaky, workspaceRoot, context);
    const footerText = footerParts.join('\n');
    const truncationNotice =
      '\n\n> ⚠️ **Output Truncated:** Remaining failure details exceeded the GitHub Actions Job Summary size limit. See the full `rca-reports` or `playwright-report` artifact below for any omitted entries.\n';

    let assembled = `${headerAndListContent}\n`;
    const reserveBytes = Buffer.byteLength(footerText + truncationNotice, 'utf8');
    let truncated = false;

    for (const block of detailBlocks) {
      const candidate = `${assembled}${block}\n\n`;
      if (Buffer.byteLength(candidate, 'utf8') + reserveBytes > maxSummaryBytes) {
        truncated = true;
        break;
      }
      assembled = candidate;
    }

    if (truncated) {
      assembled += truncationNotice;
    }

    if (footerText) {
      assembled += `\n${footerText}`;
    }

    return `${assembled.trimEnd()}\n`;
  }

  // Zero failures
  if (flaky.length > 0) {
    parts.push(
      `> ✅ **Zero Permanent Failures:** All **${totalTests}** tests resolved successfully (**${passedCount}** passed on first attempt, **${flaky.length}** recovered via automated retry).`
    );
  } else {
    parts.push(
      `> ✅ **Zero Failures Detected:** All **${totalTests}** tests passed cleanly on the first attempt.`
    );
  }
  parts.push('');

  const footerParts = buildFlakyAndFooterSections(flaky, workspaceRoot, context);
  if (footerParts.length > 0) {
    parts.push(...footerParts);
  }

  const finalOutput = `${parts.join('\n').trimEnd()}\n`;
  if (Buffer.byteLength(finalOutput, 'utf8') > maxSummaryBytes) {
    return `${finalOutput.slice(0, maxSummaryBytes - 200)}\n\n> ⚠️ **Output Truncated** to fit GitHub Actions Job Summary size limit.\n`;
  }
  return finalOutput;
}

function renderFailureDetailBlock(
  failure: RcaFailureRecord,
  index: number,
  analysisItem: RcaAnalysisItem | undefined,
  workspaceRoot: string,
  openAttr: string,
  maxErrorChars: number,
  maxStackChars: number
): string {
  const category = analysisItem?.effectiveCategory || failure.rca?.category || 'UNKNOWN';
  const confidence = Math.round(
    (analysisItem?.effectiveConfidence ?? failure.rca?.confidence ?? 0) * 100
  );
  const matchedRule = failure.rca?.evidence?.matchedRule || 'N/A';
  const testLoc = formatLocation(failure.testSourceLocation, workspaceRoot, false);
  const failLoc = formatLocation(failure.failureLocation, workspaceRoot, true);
  const attempts = failure.attempts || [];
  const attemptCount = attempts.length || (failure.retry ?? 0) + 1;

  const cleanError = cleanDiagnosticText(failure.originalError?.message, maxErrorChars) ||
    'No error message captured.';
  const cleanStack = cleanDiagnosticText(failure.originalError?.stack, maxStackChars);
  const hasDistinctStack = Boolean(cleanStack && cleanStack !== cleanError);

  const displayTitle = formatDisplayTitle(failure.testTitle, failure.testId);
  const summaryTitle = `❌ #${index} · <code>${escapeHtml(failure.testId)}</code> — ${escapeHtml(
    displayTitle
  )} (<code>${escapeHtml(category)}</code>)`;

  const lines: string[] = [];
  lines.push(`<details${openAttr}>`);
  lines.push(`<summary><strong>${summaryTitle}</strong></summary>`);
  lines.push('');
  lines.push(
    `- **Full Title:** ${escapeMarkdownTableCell(formatFullTitle(failure.fullTitle, failure.testTitle))}`
  );
  lines.push(`- **Test Spec:** \`${testLoc}\``);
  if (failLoc !== 'N/A') {
    lines.push(`- **Failure Location:** \`${failLoc}\``);
  }
  lines.push(
    `- **Status:** \`${failure.status || 'failed'}\` · **Attempts:** ${attemptCount} · **Duration:** ${formatDuration(failure.durationMs)}`
  );
  lines.push(
    `- **RCA Classification:** \`${category}\` (${confidence}% confidence · Rule: \`${matchedRule}\`)${failure.businessSeverity ? ` · **Severity:** \`${failure.businessSeverity}\`` : ''}`
  );
  if (failure.confidenceAdjustmentNote) {
    lines.push(`- **Confidence Calibration:** ${cleanDiagnosticText(failure.confidenceAdjustmentNote, 300)}`);
  }
  if (failure.rca?.explanation) {
    lines.push(`- **Diagnosis:** ${cleanDiagnosticText(failure.rca.explanation, 500)}`);
  }
  if (failure.alternatives && failure.alternatives.length > 0) {
    lines.push(`- **Competing Hypotheses (Alternatives):** ${failure.alternatives.map(a => cleanDiagnosticText(a, 150)).join('; ')}`);
  }
  if (failure.validation) {
    lines.push(`- **Validation Step:** ${cleanDiagnosticText(failure.validation, 300)}`);
  }
  const recommendedAction = analysisItem?.recommendedAction || failure.rca?.recommendedAction;
  if (recommendedAction) {
    lines.push(`- **Recommended Action:** ${cleanDiagnosticText(recommendedAction, 500)}`);
  }

  if (analysisItem?.status === 'AI_ENRICHED' && analysisItem.aiHypothesis) {
    const ai = analysisItem.aiHypothesis;
    lines.push(
      `- **AI Advisory Hypothesis (HITL Review):** \`${ai.hypothesisCategory}\` (${Math.round(
        ai.confidence * 100
      )}%) — ${cleanDiagnosticText(ai.reasoning, 400)}`
    );
  }

  lines.push('');
  lines.push('**Error Message:**');
  lines.push(makeCodeFence(cleanError, 'text'));

  if (hasDistinctStack) {
    lines.push('');
    lines.push('<details>');
    lines.push('<summary>Stack Trace</summary>');
    lines.push('');
    lines.push(makeCodeFence(cleanStack, 'text'));
    lines.push('');
    lines.push('</details>');
  }

  if (attempts.length > 1) {
    lines.push('');
    lines.push('<details>');
    lines.push(`<summary>Retry Attempt History (${attempts.length} failed attempts)</summary>`);
    lines.push('');
    lines.push('| Attempt | Duration | Error Summary |');
    lines.push('| :---: | :---: | :--- |');
    for (const attempt of attempts) {
      const label = attempt.retry === 0 ? 'Attempt 1' : `Retry ${attempt.retry}`;
      lines.push(
        `| ${label} | ${formatDuration(attempt.durationMs)} | \`${escapeMarkdownTableCell(
          extractErrorHeadline(attempt.errorMessage, 180)
        )}\` |`
      );
    }
    lines.push('');
    lines.push('</details>');
  }

  lines.push('');
  lines.push('</details>');

  return lines.join('\n');
}

function buildFlakyAndFooterSections(
  flaky: RcaFailureRecord[],
  workspaceRoot: string,
  context: PipelineSummaryContext
): string[] {
  const parts: string[] = [];

  if (flaky.length > 0) {
    parts.push('<details>');
    parts.push(
      `<summary><strong>🟡 Flaky Test Cases Recovered on Retry (${flaky.length})</strong></summary>`
    );
    parts.push('');
    parts.push(
      '| # | Test ID | Test Case | Failed Attempts | Recovered On | RCA Category | Initial Error |'
    );
    parts.push('| :---: | :--- | :--- | :---: | :---: | :--- | :--- |');

    flaky.forEach((item, idx) => {
      const recoveredLabel = item.resolvedOnRetry
        ? `Retry ${item.resolvedOnRetry.retry} (${formatDuration(item.resolvedOnRetry.durationMs)})`
        : 'Retry';
      const category = item.rca?.category || 'TIMING_OR_FLAKINESS';
      const headline = extractErrorHeadline(item.originalError?.message, 150);
      const displayTitle = formatDisplayTitle(item.testTitle, item.testId);

      parts.push(
        `| ${idx + 1} | \`${escapeMarkdownTableCell(item.testId)}\` | ${escapeMarkdownTableCell(
          displayTitle
        )} | ${item.attempts?.length || 1} | ${recoveredLabel} | \`${category}\` | \`${escapeMarkdownTableCell(
          headline
        )}\` |`
      );
    });

    parts.push('');
    flaky.forEach((item, idx) => {
      const loc = formatLocation(item.failureLocation || item.testSourceLocation, workspaceRoot, true);
      const errMsg = cleanDiagnosticText(item.originalError?.message, 1200);
      const displayTitle = formatDisplayTitle(item.testTitle, item.testId);
      parts.push(`**Flaky #${idx + 1}: \`${item.testId}\` — ${displayTitle}** (\`${loc}\`)`);
      parts.push(makeCodeFence(errMsg, 'text'));
      parts.push('');
    });

    parts.push('</details>');
    parts.push('');
  }

  const reportInfo = context.reportFilename ? ` (\`${context.reportFilename}\`)` : '';
  parts.push('---');
  parts.push(
    `<sub>Inline failure diagnostics generated directly from Playwright RCA telemetry${reportInfo} — no artifact download required. Full interactive Playwright HTML report, traces, screenshots, and videos remain available under <strong>Artifacts</strong> below.</sub>`
  );

  return parts;
}

/**
 * Append Markdown content to the GitHub Actions Step Summary file when configured.
 */
export function writeStepSummaryFile(summaryPath: string, markdown: string): void {
  const dir = path.dirname(summaryPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.appendFileSync(summaryPath, `${markdown}\n`, 'utf8');
}

interface CliArgs {
  executionId?: string;
  reportPath?: string;
  summaryFile?: string;
  outFile?: string;
  noAi: boolean;
  emitAnnotations: boolean;
}

function parseCliArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    executionId: process.env.PW_EXECUTION_ID || process.env.AGENT_EXECUTION_ID || undefined,
    summaryFile: process.env.GITHUB_STEP_SUMMARY || undefined,
    noAi: false,
    emitAnnotations: process.env.GITHUB_ACTIONS === 'true',
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--execution-id' && argv[i + 1]) {
      args.executionId = argv[++i];
    } else if (arg === '--report' && argv[i + 1]) {
      args.reportPath = argv[++i];
    } else if (arg === '--summary-file' && argv[i + 1]) {
      args.summaryFile = argv[++i];
    } else if (arg === '--out' && argv[i + 1]) {
      args.outFile = argv[++i];
    } else if (arg === '--no-ai') {
      args.noAi = true;
    } else if (arg === '--annotations') {
      args.emitAnnotations = true;
    }
  }

  return args;
}

/**
 * End-to-end pipeline entrypoint:
 * 1. Locates the RCA report for this run
 * 2. Runs RcaAgent (deterministic + optional live LLM provider)
 * 3. Prints readable failure list & error details to console
 * 4. Writes rich Markdown Job Summary to `$GITHUB_STEP_SUMMARY` (and optional `--out`)
 * 5. Emits GitHub Actions `::error` annotations for failed tests
 */
export async function runPipelineFailureSummary(argv: string[] = process.argv.slice(2)): Promise<void> {
  const args = parseCliArgs(argv);
  const workspaceRoot = process.cwd();
  const rcaDir = path.resolve(workspaceRoot, 'reports', 'rca');

  const reportFile = findRcaReportFile({
    rcaDir,
    executionId: args.executionId,
    reportPath: args.reportPath,
  });

  const context: PipelineSummaryContext = {
    branch: process.env.GITHUB_REF_NAME || undefined,
    commitSha: process.env.GITHUB_SHA || undefined,
    runNumber: process.env.GITHUB_RUN_NUMBER || undefined,
    runId: process.env.GITHUB_RUN_ID || undefined,
    repository: process.env.GITHUB_REPOSITORY || undefined,
    serverUrl: process.env.GITHUB_SERVER_URL || undefined,
    eventName: process.env.GITHUB_EVENT_NAME || undefined,
    testOutcome: process.env.TEST_OUTCOME || undefined,
    executionId: args.executionId,
    reportFilename: reportFile ? path.basename(reportFile) : undefined,
    workspaceRoot,
  };

  let report: RcaRunReport | undefined;
  let analysis: RcaAnalysisOutput | undefined;

  if (!reportFile) {
    console.log(
      args.executionId
        ? `[RCA Collector] No RCA JSON report found for execution ID "${args.executionId}". Publishing fallback summary.`
        : '[RCA Collector] No RCA JSON reports found in reports/rca/. Publishing fallback summary.'
    );
  } else {
    console.log(`[RCA Collector] Ingesting RCA report: ${path.basename(reportFile)}`);
    report = JSON.parse(fs.readFileSync(reportFile, 'utf8')) as RcaRunReport;

    const failures = report.failures || [];
    const flaky = report.flaky || [];
    console.log(
      `[RCA Collector] Summary: ${report.runSummary?.totalTests ?? 0} total, ${
        report.runSummary?.passed ?? 0
      } passed, ${failures.length} failed, ${flaky.length} flaky.`
    );

    if (failures.length > 0) {
      if (!args.noAi) {
        try {
          const provider = ProviderFactory.createProvider();
          console.log(
            `[RCA Collector] Diagnostic Provider: ${provider.metadata.name} (${provider.metadata.executionMode})`
          );
          const agent = new RcaAgent(provider);
          analysis = await agent.analyzeReport(report);
          console.log(
            `[RCA Collector] RCA Analysis completed for ${analysis.totalFailuresAnalyzed} failure(s):`
          );
          for (const item of analysis.analyses) {
            console.log(
              `  - [${item.effectiveCategory}] ${item.testId}: ${item.explanation.slice(0, 120)}...`
            );
          }
        } catch (rcaErr: unknown) {
          const msg = rcaErr instanceof Error ? rcaErr.message : String(rcaErr);
          console.warn(
            `[RCA Collector] Non-fatal RCA enrichment warning (continuing with deterministic summary): ${msg}`
          );
        }
      }
    } else {
      console.log('[RCA Collector] All tests passed cleanly. No failure diagnosis required.');
    }

    // Print human-readable failure list & error details directly in CI logs
    console.log('\n' + buildConsoleFailureDigest(report, workspaceRoot));

    // Emit native GitHub Actions error annotations
    if (args.emitAnnotations && failures.length > 0) {
      const annotations = buildGitHubAnnotations(report, workspaceRoot);
      for (const annotation of annotations) {
        console.log(annotation);
      }
    }
  }

  const markdown = buildPipelineStepSummary(report, analysis, context);

  if (args.summaryFile) {
    try {
      writeStepSummaryFile(args.summaryFile, markdown);
      console.log(`[Pipeline Summary] Published failure summary to ${args.summaryFile}`);
    } catch (writeErr: unknown) {
      const msg = writeErr instanceof Error ? writeErr.message : String(writeErr);
      console.warn(`[Pipeline Summary] Warning: Could not write to step summary file: ${msg}`);
    }
  }

  if (args.outFile) {
    const outPath = path.resolve(args.outFile);
    const outDir = path.dirname(outPath);
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }
    fs.writeFileSync(outPath, markdown, 'utf8');
    console.log(`[Pipeline Summary] Wrote Markdown summary preview to ${outPath}`);
  }
}

if (require.main === module) {
  runPipelineFailureSummary().catch(err => {
    console.warn('[Pipeline Summary] Non-fatal top-level warning:', err);
    process.exit(0);
  });
}
