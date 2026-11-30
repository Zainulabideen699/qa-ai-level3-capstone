import { LLMProvider, ModelMessage, GenerationOptions, ProviderMetadata } from './types';

export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-4-20250514';
const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_API_VERSION = '2023-06-01';

/**
 * Extract clean JSON text from an LLM response that may be wrapped in markdown code fences.
 */
export function extractJsonPayload(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '{}';

  const fencedMatch = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }

  // Fallback: locate outermost JSON object or array if preceded/followed by prose
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');

  if (firstObj !== -1 && lastObj > firstObj && (firstArr === -1 || firstObj < firstArr)) {
    return trimmed.slice(firstObj, lastObj + 1);
  }
  if (firstArr !== -1 && lastArr > firstArr) {
    return trimmed.slice(firstArr, lastArr + 1);
  }

  return trimmed;
}

/**
 * Live Anthropic Claude provider adapter using native Node.js fetch.
 * Connects directly to the Anthropic Messages API when ANTHROPIC_API_KEY is configured.
 */
export class ClaudeProvider implements LLMProvider {
  readonly metadata: ProviderMetadata;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(
    apiKey: string,
    model: string = process.env.ANTHROPIC_MODEL || process.env.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL
  ) {
    this.apiKey = apiKey;
    this.model = model;
    this.metadata = {
      name: 'Anthropic Claude Provider',
      isLive: true,
      executionMode: 'AI_POWERED',
      modelIdentifier: this.model,
    };
  }

  private buildRequestParts(messages: ModelMessage[], extraSystemPrompt?: string): {
    system?: string;
    chatMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  } {
    const systemParts = messages
      .filter(m => m.role === 'system')
      .map(m => m.content.trim())
      .filter(Boolean);

    if (extraSystemPrompt) {
      systemParts.push(extraSystemPrompt);
    }

    const chatMessages = messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: m.content,
      }));

    if (chatMessages.length === 0) {
      chatMessages.push({ role: 'user', content: 'Please respond according to the system instructions.' });
    }

    return {
      system: systemParts.length > 0 ? systemParts.join('\n\n') : undefined,
      chatMessages,
    };
  }

  private extractTextFromResponse(data: any): string {
    const blocks = Array.isArray(data?.content) ? data.content : [];
    const text = blocks
      .filter((block: any) => block && block.type === 'text' && typeof block.text === 'string')
      .map((block: any) => block.text)
      .join('\n')
      .trim();

    if (!text) {
      throw new Error(`Empty response from Anthropic Claude API: ${JSON.stringify(data).slice(0, 300)}`);
    }

    return text;
  }

  async generateText(messages: ModelMessage[], options?: GenerationOptions): Promise<string> {
    const { system, chatMessages } = this.buildRequestParts(messages);

    const payload: Record<string, unknown> = {
      model: this.model,
      max_tokens: options?.maxTokens ?? 4096,
      temperature: options?.temperature ?? 0.2,
      messages: chatMessages,
    };

    if (system) {
      payload.system = system;
    }

    const response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': ANTHROPIC_API_VERSION,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic Claude API error (HTTP ${response.status}): ${errText.slice(0, 300)}`);
    }

    const data: any = await response.json();
    return this.extractTextFromResponse(data);
  }

  async generateStructured<T>(
    messages: ModelMessage[],
    schemaDescription: string,
    options?: GenerationOptions
  ): Promise<T> {
    const schemaInstruction =
      `You must return ONLY valid, parseable JSON (no markdown fences, no commentary) strictly adhering to this schema:\n${schemaDescription}`;

    const { system, chatMessages } = this.buildRequestParts(messages, schemaInstruction);

    const payload: Record<string, unknown> = {
      model: this.model,
      max_tokens: options?.maxTokens ?? 8192,
      temperature: options?.temperature ?? 0.1,
      messages: chatMessages,
    };

    if (system) {
      payload.system = system;
    }

    const response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': ANTHROPIC_API_VERSION,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic Claude API error (HTTP ${response.status}): ${errText.slice(0, 300)}`);
    }

    const data: any = await response.json();
    const rawText = this.extractTextFromResponse(data);
    const jsonText = extractJsonPayload(rawText);

    let parsed: any = JSON.parse(jsonText);
    if (options?.task === 'AUTOMATION_AUTHORING' && parsed) {
      if (Array.isArray(parsed)) {
        parsed = { generatedFiles: parsed };
      } else if (!parsed.generatedFiles && Array.isArray(parsed.files)) {
        parsed.generatedFiles = parsed.files;
      }
    }

    return parsed as T;
  }
}
