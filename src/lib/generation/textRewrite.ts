import { generateObject } from 'ai';
import {
  AI_TEXT_REWRITE_MAX_TOKENS,
  AI_TEXT_REWRITE_MODEL,
  AiTextRewriteResultSchema,
  buildAiTextRewriteSystemPrompt,
  buildAiTextRewriteUserPrompt,
  normalizeAiTextRewriteResult,
  type AiTextCurrentStyle,
  type AiTextRewriteInput,
  type AiTextRewriteResult,
} from '../aiTextRewrite';
import { getGoogleFontResolver } from '../googleFontsCatalog';
import { GenerationError } from './errors';
import {
  formatGatewayError,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
  OPENAI_OBJECT_PROVIDER_OPTIONS,
  repairModelJson,
} from './gateway';

const LOG_PREFIX = '[textRewrite]';
const DEFAULT_LLM_TIMEOUT_MS = 60_000;

const DEFAULT_FALLBACK_STYLE: AiTextCurrentStyle = {
  color: '#111827',
  fontFamily: 'Inter',
  fontSize: 32,
  fontWeight: 600,
  curveAmount: 0,
};

/**
 * Design/rewrite canvas text via AI Gateway.
 * Author: Mike
 */
export async function rewriteCanvasText(
  input: AiTextRewriteInput,
): Promise<AiTextRewriteResult> {
  if (!hasGatewayCredentials()) {
    console.error(`${LOG_PREFIX} Missing AI_GATEWAY_API_KEY and VERCEL_OIDC_TOKEN.`);
    throw new GenerationError(
      'LLM_FAILED',
      'AI Gateway credentials are missing. Run vercel env pull or set AI_GATEWAY_API_KEY.',
      503,
    );
  }

  const model = process.env.GENERATION_MODEL ?? AI_TEXT_REWRITE_MODEL;
  const system = buildAiTextRewriteSystemPrompt();
  const prompt = buildAiTextRewriteUserPrompt(input);
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_TIMEOUT_MS);
  const fallbackStyle = input.currentStyle ?? DEFAULT_FALLBACK_STYLE;
  const resolveGoogleFont = getGoogleFontResolver();

  logAiCallInput(LOG_PREFIX, 'text rewrite', {
    model,
    schema: 'AiTextRewriteResultSchema',
    system,
    prompt,
    maxOutputTokens: AI_TEXT_REWRITE_MAX_TOKENS,
    temperature: 0.5,
  });

  try {
    const result = await generateObject({
      model,
      providerOptions: model.startsWith('openai/') ? OPENAI_OBJECT_PROVIDER_OPTIONS : undefined,
      schema: AiTextRewriteResultSchema,
      system,
      prompt,
      maxOutputTokens: AI_TEXT_REWRITE_MAX_TOKENS,
      temperature: 0.5,
      abortSignal: AbortSignal.timeout(timeoutMs),
      experimental_repairText: repairModelJson,
    });

    logAiCallOutput(LOG_PREFIX, 'text rewrite', result);

    return normalizeAiTextRewriteResult(result.object, {
      fallbackStyle,
      resolveGoogleFont,
    });
  } catch (error) {
    if (error instanceof GenerationError) {
      throw error;
    }

    console.error(`${LOG_PREFIX} AI Gateway call failed`, {
      model,
      error: formatGatewayError(error),
    });

    const message =
      error instanceof Error && error.message.trim().length > 0
        ? error.message
        : 'AI Gateway call failed.';

    throw new GenerationError('LLM_FAILED', message, 502);
  }
}
