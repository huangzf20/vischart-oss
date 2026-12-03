import { NoObjectGeneratedError, generateObject } from 'ai';
import { titleFromPrompt } from '../createFlow';
import { isProjectType } from '../projectCatalog';
import { projectTypeFromArtboard } from '../projectTypeFromArtboard';
import { GenerationError } from './errors';
import { clampModelTimeoutMs } from './functionBudget';
import {
  describeObjectGenerationFailure,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
  OPENAI_OBJECT_PROVIDER_OPTIONS,
  repairModelJson,
} from './gateway';
import {
  buildCreationPlanRetryPrompt,
  buildCreationPlanSystemPrompt,
  buildCreationPlanUserPrompt,
} from './prompts';
import { CreationPlanSchema } from './creationPlanSchema';
import { fallbackLayoutArchetype } from './layoutArchetypes';
import type { CreationPlan, CreationPagePlan, DataProfile, GenerateInput } from './types';

const DEFAULT_MODEL = 'anthropic/claude-sonnet-5.5';
const LOG_PREFIX = '[creationPlan]';
const DEFAULT_LLM_TIMEOUT_MS = 120_000;
const MIN_RETRY_BUDGET_MS = 30_000;

function derivePageLabels(page: CreationPagePlan, input: GenerateInput): CreationPagePlan {
  const headline = page.headline ?? page.prompt.slice(0, 120);
  return {
    ...page,
    name: page.name ?? `Page ${page.page}`,
    description: page.description ?? page.prompt,
    headline,
    coreMessage: page.coreMessage ?? page.prompt,
    subheadline: page.subheadline,
  };
}

/** Auto page counts are capped so an open-ended prompt cannot bill an unbounded job. */
export const MAX_AUTO_PAGES = 6;

/** Repeat earlier pages so a requested page count is always billed in full. */
function padPages(pages: CreationPagePlan[], target: number): CreationPagePlan[] {
  if (pages.length >= target || pages.length === 0) {
    return pages;
  }

  const padded = [...pages];
  while (padded.length < target) {
    const source = pages[padded.length % pages.length];
    // Repeated content still gets its own layout so padded pages do not look identical.
    padded.push({ ...source, page: padded.length + 1, layout: undefined });
  }
  return padded;
}

export function normalizeCreationPlan(plan: CreationPlan, input: GenerateInput): CreationPlan {
  const requested = input.pageCount === 'auto' ? null : Math.max(1, Number(input.pageCount));
  const pageLimit = requested ?? Math.min(plan.pages.length, MAX_AUTO_PAGES);
  const sized = requested
    ? padPages(plan.pages.slice(0, requested), requested)
    : plan.pages.slice(0, pageLimit);

  const pages = sized.map((page, index) =>
    derivePageLabels(
      {
        ...page,
        page: index + 1,
        data: page.data ?? [],
        layout: page.layout ?? fallbackLayoutArchetype(index),
      },
      input,
    ),
  );

  const projectType = input.artboard
    ? projectTypeFromArtboard(input.artboard)
    : isProjectType(plan.projectType)
      ? plan.projectType
      : pages.length === 1
        ? 'poster'
        : 'presentation';

  return {
    ...plan,
    projectName: plan.projectName || titleFromPrompt(input.prompt),
    projectType,
    pages,
  };
}

export async function createCreationPlan(
  profile: DataProfile,
  input: GenerateInput,
): Promise<CreationPlan> {
  if (!hasGatewayCredentials()) {
    console.error(`${LOG_PREFIX} Missing AI_GATEWAY_API_KEY and VERCEL_OIDC_TOKEN.`);
    throw new GenerationError(
      'LLM_FAILED',
      'AI Gateway credentials are missing. Run vercel env pull or set AI_GATEWAY_API_KEY.',
      503,
    );
  }

  const model = process.env.GENERATION_MODEL ?? DEFAULT_MODEL;
  const authMode = process.env.AI_GATEWAY_API_KEY ? 'AI_GATEWAY_API_KEY' : 'VERCEL_OIDC_TOKEN';
  const system = buildCreationPlanSystemPrompt();
  const prompt = buildCreationPlanUserPrompt(profile, input);

  console.info(`${LOG_PREFIX} Calling AI Gateway`, { model, authMode });
  logAiCallInput(LOG_PREFIX, 'creation plan', {
    model,
    schema: 'CreationPlanSchema',
    system,
    prompt,
    temperature: 0.45,
  });

  const timeoutMs = clampModelTimeoutMs(
    Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_TIMEOUT_MS),
  );
  const deadline = Date.now() + timeoutMs;

  const runAttempt = (attemptPrompt: string, attemptTimeoutMs: number) =>
    generateObject({
      model,
      providerOptions: model.startsWith('openai/') ? OPENAI_OBJECT_PROVIDER_OPTIONS : undefined,
      schema: CreationPlanSchema,
      system,
      prompt: attemptPrompt,
      maxRetries: 0,
      temperature: 0.45,
      abortSignal: AbortSignal.timeout(attemptTimeoutMs),
      experimental_repairText: repairModelJson,
    });

  try {
    const result = await runAttempt(prompt, timeoutMs);
    logAiCallOutput(LOG_PREFIX, 'creation plan', result);
    return normalizeCreationPlan(result.object, input);
  } catch (error) {
    const failure = describeObjectGenerationFailure(error);
    const retryBudgetMs = deadline - Date.now();

    if (!NoObjectGeneratedError.isInstance(error) || retryBudgetMs < MIN_RETRY_BUDGET_MS) {
      console.error(`${LOG_PREFIX} AI Gateway call failed`, { model, authMode, error: failure });
      throw toPlanError(error);
    }

    console.warn(
      `${LOG_PREFIX} schema miss, retrying once (model=${model}, budget=${retryBudgetMs}ms)\n${failure}`,
    );

    try {
      const result = await runAttempt(buildCreationPlanRetryPrompt(prompt, failure), retryBudgetMs);
      logAiCallOutput(LOG_PREFIX, 'creation plan retry', result);
      return normalizeCreationPlan(result.object, input);
    } catch (retryError) {
      console.error(`${LOG_PREFIX} retry failed`, {
        model,
        authMode,
        error: describeObjectGenerationFailure(retryError),
      });
      throw toPlanError(retryError);
    }
  }
}

function toPlanError(error: unknown): GenerationError {
  const message =
    error instanceof Error && error.message.trim().length > 0
      ? error.message
      : 'AI Gateway call failed.';

  return new GenerationError('LLM_FAILED', message, 502);
}
