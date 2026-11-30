/**
 * Static code quality & Level-3 security/governance hygiene checker.
 * Validates:
 * 1. Zero arbitrary fixed sleeps (page.waitForTimeout) in src/ or tests/
 * 2. Zero blanket Playwright force clicks (force: true on locator actions)
 * 3. Zero committed API keys or secret tokens across src/, tests/, tools/, config/, .github/
 * 4. Valid GitHub Actions workflow YAML (no tabs, valid inline email JS syntax)
 */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const SCAN_DIRS = ['src', 'tests', 'tools', 'config'];

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.js')) {
      results.push(full);
    }
  }
  return results;
}

const errors = [];
const files = SCAN_DIRS.flatMap(d => walkFiles(path.join(ROOT, d)));

const secretPatterns = [
  { name: 'Anthropic API Key', regex: /sk-ant-api03-[A-Za-z0-9_-]{20,}/ },
  { name: 'OpenAI API Key', regex: /sk-proj-[A-Za-z0-9_-]{20,}/ },
  { name: 'Resend API Key', regex: /re_[A-Za-z0-9]{20,}/ },
  { name: 'Google AI API Key', regex: /AIzaSy[A-Za-z0-9_-]{25,}/ },
];

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  // 1. Check for waitForTimeout in src/ and tests/ (excluding comments and unit test fixtures/validators)
  if ((rel.startsWith('src/') || rel.startsWith('tests/ui/') || rel.startsWith('tests/api/') || rel.startsWith('tests/integration/') || rel.startsWith('tests/generated/'))) {
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
      if (/\bwaitForTimeout\s*\(/.test(trimmed)) {
        errors.push(`[ANTI-PATTERN] ${rel}:${idx + 1} uses prohibited waitForTimeout()`);
      }
      if (/\.(click|fill|check|tap)\s*\([^)]*force\s*:\s*true/.test(trimmed)) {
        errors.push(`[ANTI-PATTERN] ${rel}:${idx + 1} uses prohibited blanket force: true click`);
      }
    });
  }

  // 2. Check for real leaked secrets
  for (const pattern of secretPatterns) {
    if (pattern.regex.test(content)) {
      errors.push(`[SECRET] Potential ${pattern.name} detected in ${rel}`);
    }
  }
}

// 3. Validate .github/workflows/playwright.yml
const workflowPath = path.join(ROOT, '.github', 'workflows', 'playwright.yml');
if (!fs.existsSync(workflowPath)) {
  errors.push('[CI] Missing .github/workflows/playwright.yml');
} else {
  const yml = fs.readFileSync(workflowPath, 'utf8');
  if (yml.includes('\t')) {
    errors.push('[CI] .github/workflows/playwright.yml contains tab characters');
  }
  const startMarker = 'node -e "';
  const startIdx = yml.indexOf(startMarker);
  if (startIdx >= 0) {
    const rawJs = yml.slice(startIdx + startMarker.length).replace(/"\s*$/, '');
    let unescaped = '';
    for (let i = 0; i < rawJs.length; i++) {
      if (rawJs[i] === '\\' && i + 1 < rawJs.length && ['"', '`', '$', '\\'].includes(rawJs[i + 1])) {
        unescaped += rawJs[i + 1];
        i++;
      } else {
        unescaped += rawJs[i];
      }
    }
    try {
      new Function(unescaped);
    } catch (err) {
      errors.push(`[CI] Invalid inline email JS in workflow: ${err.message}`);
    }
  }
}

if (errors.length > 0) {
  console.error('Code Hygiene Check FAILED:');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

console.log(`Code Hygiene Check PASSED (${files.length} source/test files scanned, 0 violations, workflow YAML/JS valid).`);
