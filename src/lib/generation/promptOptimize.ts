import { generateText } from 'ai';
import {
  AI_PROMPT_OPTIMIZE_MAX_TOKENS,
  AI_PROMPT_OPTIMIZE_MODEL,
  buildAiPromptOptimizeSystemPrompt,
  normalizeAiPromptOptimizeResult,
  type AiPromptOptimizeInput,
} from '../aiPromptOptimize';
import { GenerationError } from './errors';
import {
  formatGatewayError,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
} from './gateway';

const LOG_PREFIX = '[promptOptimize]';
const DEFAULT_LLM_TIMEOUT_MS = 60_000;

/** Optimize an image or SVG prompt through AI Gateway. Author: Mike */
export async function optimizePrompt(input: AiPromptOptimizeInput): Promise<string> {
  if (!hasGatewayCredentials()) {
    throw new GenerationError(
      'LLM_FAILED',
      'AI Gateway credentials are missing. Run vercel env pull or set AI_GATEWAY_API_KEY.',
      503,
    );
  }

  const system = buildAiPromptOptimizeSystemPrompt(input.kind);
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_TIMEOUT_MS);

  logAiCallInput(LOG_PREFIX, 'prompt optimize', {
    kind: input.kind,
    model: AI_PROMPT_OPTIMIZE_MODEL,
    prompt: input.prompt,
    system,
    maxOutputTokens: AI_PROMPT_OPTIMIZE_MAX_TOKENS,
    maxRetries: 0,
  });

  try {
    const result = await generateText({
      model: AI_PROMPT_OPTIMIZE_MODEL,
      system,
      prompt: input.prompt,
      maxOutputTokens: AI_PROMPT_OPTIMIZE_MAX_TOKENS,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(timeoutMs),
    });

    logAiCallOutput(LOG_PREFIX, 'prompt optimize', result);
    return normalizeAiPromptOptimizeResult(result.text);
  } catch (error) {
    if (error instanceof GenerationError) {
      throw error;
    }
    const message =
      error instanceof Error && error.message.trim()
        ? error.message
        : 'AI prompt optimization failed.';
    console.error(`${LOG_PREFIX} AI Gateway call failed`, {
      model: AI_PROMPT_OPTIMIZE_MODEL,
      error: formatGatewayError(error),
    });
    throw new GenerationError('LLM_FAILED', message, 502);
  }
}
