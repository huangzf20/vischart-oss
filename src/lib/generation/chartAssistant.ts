import { NoObjectGeneratedError, generateObject } from 'ai';
import {
  AI_CHART_ASSISTANT_MAX_TOKENS,
  AI_CHART_ASSISTANT_MODEL,
  AiChartAssistantChartStateSchema,
  buildAiChartAssistantRetryPrompt,
  buildAiChartAssistantSystemPrompt,
  buildAiChartAssistantUserPrompt,
  type AiChartAssistantInput,
  type AiChartAssistantResult,
} from '../aiChartAssistant';
import { GenerationError } from './errors';
import {
  formatGatewayError,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
  OPENAI_OBJECT_PROVIDER_OPTIONS,
} from './gateway';

const LOG_PREFIX = '[chartAssistant]';
const DEFAULT_LLM_TIMEOUT_MS = 60_000;

/**
 * Edit a canvas chart via AI Gateway: the current chart (data +
 * settings + configurable fields) is the system prompt, the user's instruction is the
 * prompt. Output must be valid JSON matching the chart schema; on failure the model
 * gets exactly one more attempt with the validation error attached.
 * Author: Mike
 */
export async function generateChartAssistantPatch(
  input: AiChartAssistantInput,
): Promise<AiChartAssistantResult> {
  if (!hasGatewayCredentials()) {
    console.error(`${LOG_PREFIX} Missing AI_GATEWAY_API_KEY and VERCEL_OIDC_TOKEN.`);
    throw new GenerationError(
      'LLM_FAILED',
      'AI Gateway credentials are missing. Run vercel env pull or set AI_GATEWAY_API_KEY.',
      503,
    );
  }

  const { prompt: userPrompt, ...chart } = input;
  const model = process.env.GENERATION_MODEL ?? AI_CHART_ASSISTANT_MODEL;
  const system = buildAiChartAssistantSystemPrompt(chart);
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_TIMEOUT_MS);

  const runAttempt = (attemptPrompt: string) =>
    generateObject({
      model,
      providerOptions: model.startsWith('openai/') ? OPENAI_OBJECT_PROVIDER_OPTIONS : undefined,
      schema: AiChartAssistantChartStateSchema,
      system,
      prompt: attemptPrompt,
      maxOutputTokens: AI_CHART_ASSISTANT_MAX_TOKENS,
      temperature: 0.4,
      abortSignal: AbortSignal.timeout(timeoutMs),
    });

  const initialPrompt = buildAiChartAssistantUserPrompt(userPrompt);
  logAiCallInput(LOG_PREFIX, 'chart assistant', {
    model,
    schema: 'AiChartAssistantChartStateSchema',
    system,
    prompt: initialPrompt,
    maxOutputTokens: AI_CHART_ASSISTANT_MAX_TOKENS,
    temperature: 0.4,
  });

  try {
    const result = await runAttempt(initialPrompt);
    logAiCallOutput(LOG_PREFIX, 'chart assistant', result);
    return result.object;
  } catch (firstError) {
    if (!NoObjectGeneratedError.isInstance(firstError)) {
      console.error(`${LOG_PREFIX} AI Gateway call failed`, {
        model,
        error: formatGatewayError(firstError),
      });
      throw toGenerationError(firstError);
    }

    console.warn(`${LOG_PREFIX} Invalid JSON from model, retrying once`, {
      model,
      error: firstError.message,
    });

    const retryPrompt = buildAiChartAssistantRetryPrompt(
      initialPrompt,
      firstError.text ?? '',
      firstError.message,
    );

    logAiCallInput(LOG_PREFIX, 'chart assistant retry', {
      model,
      prompt: retryPrompt,
    });

    try {
      const result = await runAttempt(retryPrompt);
      logAiCallOutput(LOG_PREFIX, 'chart assistant retry', result);
      return result.object;
    } catch (secondError) {
      console.error(`${LOG_PREFIX} Retry also failed`, {
        model,
        error: formatGatewayError(secondError),
      });
      throw toGenerationError(secondError, 'AI returned invalid chart JSON twice.');
    }
  }
}

function toGenerationError(error: unknown, fallbackMessage?: string): GenerationError {
  if (error instanceof GenerationError) {
    return error;
  }

  const message =
    fallbackMessage ??
    (error instanceof Error && error.message.trim().length > 0
      ? error.message
      : 'AI Gateway call failed.');

  return new GenerationError('LLM_FAILED', message, 502);
}
