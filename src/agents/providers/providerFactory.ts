import { LLMProvider } from './types';
import { ClaudeProvider } from './claudeProvider';
import { GeminiProvider } from './geminiProvider';
import { OpenAIProvider } from './openaiProvider';
import { ModelFreeFallbackProvider } from './fallbackProvider';

export type ProviderPreference = 'claude' | 'anthropic' | 'gemini' | 'openai' | 'fallback';

/**
 * Factory for instantiating provider-independent model adapters.
 *
 * Checks environment credentials in priority order:
 * 1. ANTHROPIC_API_KEY -> Anthropic Claude Provider
 * 2. GEMINI_API_KEY -> Google Gemini Provider
 * 3. OPENAI_API_KEY -> OpenAI Provider
 * 4. None -> Deterministic Model-Free Quality Engineering Fallback Engine
 */
export class ProviderFactory {
  public static createProvider(preferredProvider?: ProviderPreference): LLMProvider {
    if (preferredProvider === 'fallback') {
      return new ModelFreeFallbackProvider();
    }

    const anthropicKey = process.env.ANTHROPIC_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if ((preferredProvider === 'claude' || preferredProvider === 'anthropic') && anthropicKey) {
      return new ClaudeProvider(anthropicKey);
    }

    if (preferredProvider === 'gemini' && geminiKey) {
      return new GeminiProvider(geminiKey);
    }

    if (preferredProvider === 'openai' && openaiKey) {
      return new OpenAIProvider(openaiKey);
    }

    if (anthropicKey) {
      return new ClaudeProvider(anthropicKey);
    }

    if (geminiKey) {
      return new GeminiProvider(geminiKey);
    }

    if (openaiKey) {
      return new OpenAIProvider(openaiKey);
    }

    // Default to deterministic model-free fallback when no API key is configured
    return new ModelFreeFallbackProvider();
  }
}
