import { test, expect } from '@playwright/test';
import { ClaudeProvider, DEFAULT_CLAUDE_MODEL, extractJsonPayload } from '../../src/agents/providers/claudeProvider';
import { ProviderFactory } from '../../src/agents/providers/providerFactory';

test.describe('Anthropic Claude LLM Provider & Factory Priority', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  test.afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
  });

  test('TC-VAL-LLM-001: ProviderFactory prioritizes ANTHROPIC_API_KEY over Gemini and OpenAI', () => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
    process.env.GEMINI_API_KEY = 'gm-test-key';
    process.env.OPENAI_API_KEY = 'sk-openai-test-key';

    const provider = ProviderFactory.createProvider();

    expect(provider.metadata.name).toBe('Anthropic Claude Provider');
    expect(provider.metadata.isLive).toBe(true);
    expect(provider.metadata.executionMode).toBe('AI_POWERED');
    expect(provider.metadata.modelIdentifier).toBe(DEFAULT_CLAUDE_MODEL);
  });

  test('TC-VAL-LLM-002: ProviderFactory supports explicit --provider claude, gemini, and fallback preferences', () => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
    process.env.GEMINI_API_KEY = 'gm-test-key';

    expect(ProviderFactory.createProvider('claude').metadata.name).toBe('Anthropic Claude Provider');
    expect(ProviderFactory.createProvider('anthropic').metadata.name).toBe('Anthropic Claude Provider');
    expect(ProviderFactory.createProvider('gemini').metadata.name).toBe('Google Gemini Provider');
    expect(ProviderFactory.createProvider('fallback').metadata.isLive).toBe(false);
  });

  test('TC-VAL-LLM-003: ClaudeProvider calls Anthropic Messages API with correct headers and system prompt', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'Diagnosis complete.' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const provider = new ClaudeProvider('sk-ant-secret-123', 'claude-sonnet-4-20250514');
    const result = await provider.generateText([
      { role: 'system', content: 'You are a QA diagnostic assistant.' },
      { role: 'user', content: 'Summarize the failure.' },
    ]);

    expect(result).toBe('Diagnosis complete.');
    expect(capturedUrl).toBe('https://api.anthropic.com/v1/messages');

    const headers = capturedInit?.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-ant-secret-123');
    expect(headers['anthropic-version']).toBe('2023-06-01');

    const body = JSON.parse(String(capturedInit?.body));
    expect(body.model).toBe('claude-sonnet-4-20250514');
    expect(body.system).toBe('You are a QA diagnostic assistant.');
    expect(body.messages).toEqual([{ role: 'user', content: 'Summarize the failure.' }]);
  });

  test('TC-VAL-LLM-004: ClaudeProvider parses fenced JSON in generateStructured and normalizes AUTOMATION_AUTHORING arrays', async () => {
    global.fetch = (async () => {
      return new Response(
        JSON.stringify({
          content: [
            {
              type: 'text',
              text: '```json\n[{"filename":"test.spec.ts","content":"console.log(1);"}]\n```',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const provider = new ClaudeProvider('sk-ant-secret-123');
    const parsed = await provider.generateStructured<{ generatedFiles: Array<{ filename: string }> }>(
      [{ role: 'user', content: 'Generate spec' }],
      '{ generatedFiles: [] }',
      { task: 'AUTOMATION_AUTHORING' }
    );

    expect(parsed.generatedFiles).toHaveLength(1);
    expect(parsed.generatedFiles[0].filename).toBe('test.spec.ts');
  });

  test('TC-VAL-LLM-005: extractJsonPayload cleanly unwraps fenced or prose-wrapped JSON', () => {
    expect(extractJsonPayload('```json\n{"ok":true}\n```')).toBe('{"ok":true}');
    expect(extractJsonPayload('Here is the JSON:\n{"category":"PRODUCT_DEFECT"}\nDone.')).toBe(
      '{"category":"PRODUCT_DEFECT"}'
    );
  });
});
