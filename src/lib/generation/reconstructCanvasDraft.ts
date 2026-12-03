/**
 * Vision reconstruction: blueprint image + CreationPlan → CanvasDraft.
 * Author: Mike
 */
import { NoObjectGeneratedError, generateObject } from 'ai';
import { GenerationError } from './errors';
import { AI_MODEL_TIMEOUT_CEILING_MS, clampModelTimeoutMs } from './functionBudget';
import {
  describeObjectGenerationFailure,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
  OPENAI_OBJECT_PROVIDER_OPTIONS,
  repairModelJson,
} from './gateway';
import { longRunningGateway, OPENAI_GATEWAY_ROUTING } from './longRunningGateway';
import {
  buildCanvasDraftReferencePrompt,
  buildCanvasDraftRetryPrompt,
  buildCanvasDraftSystemPrompt,
  buildCanvasDraftUserPrompt,
} from './canvasDraftPrompts';
import { buildCanvasDraftSchema, type CanvasDraft } from './canvasDraftSchema';
import { downloadGenerationBytes } from './generationArtifacts';
import type { CreationPagePlan, GenerateInput } from './types';

const DEFAULT_MODEL = 'anthropic/claude-sonnet-5.5';
const LOG_PREFIX = '[reconstructCanvasDraft]';
const DEFAULT_LLM_TIMEOUT_MS = AI_MODEL_TIMEOUT_CEILING_MS;
const MAX_OUTPUT_TOKENS = 24_000;
const MIN_RETRY_BUDGET_MS = 45_000;

export type ReconstructCanvasDraftParams = {
  artboard: { width: number; height: number };
  blueprintPath: string;
  input: GenerateInput;
  page: CreationPagePlan;
};

export async function reconstructCanvasDraft(
  params: ReconstructCanvasDraftParams,
): Promise<CanvasDraft> {
  if (!hasGatewayCredentials()) {
    throw new GenerationError(
      'LLM_FAILED',
      'AI Gateway credentials are missing. Run vercel env pull or set AI_GATEWAY_API_KEY.',
      503,
    );
  }

  const model = process.env.GENERATION_MODEL ?? DEFAULT_MODEL;
  const schema = buildCanvasDraftSchema(params.artboard);
  const system = [buildCanvasDraftSystemPrompt(), buildCanvasDraftReferencePrompt()].join('\n\n');
  const prompt = buildCanvasDraftUserPrompt({
    artboard: params.artboard,
    input: params.input,
    page: params.page,
  });
  const timeoutMs = clampModelTimeoutMs(
    Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_TIMEOUT_MS),
  );

  const blueprint = await downloadGenerationBytes(params.blueprintPath);

  logAiCallInput(LOG_PREFIX, 'canvas draft reconstruction', {
    model,
    schema: 'CanvasDraftSchema',
    system,
    prompt,
    blueprintPath: params.blueprintPath,
    blueprintBytes: blueprint.bytes.byteLength,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    timeoutMs,
  });

  const deadline = Date.now() + timeoutMs;
  const runAttempt = (attemptPrompt: string, attemptTimeoutMs: number) =>
    generateObject({
      model: longRunningGateway(model),
      providerOptions: model.startsWith('openai/')
        ? {
            ...OPENAI_OBJECT_PROVIDER_OPTIONS,
            gateway: OPENAI_GATEWAY_ROUTING,
          }
        : undefined,
      schema,
      system,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text' as const, text: attemptPrompt },
            {
              type: 'image' as const,
              image: blueprint.bytes,
              mediaType: blueprint.contentType.startsWith('image/')
                ? blueprint.contentType
                : 'image/png',
            },
          ],
        },
      ],
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries: 0,
      temperature: 0.4,
      abortSignal: AbortSignal.timeout(attemptTimeoutMs),
      experimental_repairText: repairModelJson,
    });

  try {
    const result = await runAttempt(prompt, timeoutMs);
    logAiCallOutput(LOG_PREFIX, 'canvas draft reconstruction', result);
    return result.object;
  } catch (error) {
    const failure = describeObjectGenerationFailure(error);
    const retryBudgetMs = deadline - Date.now();

    if (!NoObjectGeneratedError.isInstance(error) || retryBudgetMs < MIN_RETRY_BUDGET_MS) {
      console.error(`${LOG_PREFIX} reconstruction failed (model=${model})\n${failure}`);
      throw toReconstructionError(error);
    }

    console.warn(
      `${LOG_PREFIX} schema miss, retrying once (model=${model}, budget=${retryBudgetMs}ms)\n${failure}`,
    );

    try {
      const result = await runAttempt(
        buildCanvasDraftRetryPrompt(prompt, failure),
        retryBudgetMs,
      );
      logAiCallOutput(LOG_PREFIX, 'canvas draft reconstruction retry', result);
      return result.object;
    } catch (retryError) {
      console.error(
        `${LOG_PREFIX} retry failed (model=${model})\n${describeObjectGenerationFailure(retryError)}`,
      );
      throw toReconstructionError(retryError);
    }
  }
}

function isAbortOrTimeoutError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /timeout|aborted|AbortError|other side closed|Cannot connect to API/i.test(message);
}

function toReconstructionError(error: unknown): GenerationError {
  if (isAbortOrTimeoutError(error)) {
    return new GenerationError(
      'LLM_FAILED',
      'The model timed out while reconstructing the canvas. Try again.',
      504,
    );
  }
  return new GenerationError('LLM_FAILED', 'Canvas reconstruction failed.', 502);
}
