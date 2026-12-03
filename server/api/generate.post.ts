import { defineEventHandler } from 'nitro/h3';
import { start } from 'workflow/api';
import {
  composeReservedPages,
  creditCostFor,
  logAiRequest,
  refundCredits,
  settleComposeCredits,
  spendCredits,
} from '../../api/_lib/credits';
import { assertAiRateLimit } from '../../api/_lib/rateLimit';
import { assertPromptAllowed } from '../../api/_lib/promptSift';
import {
  GENERATION_ARTIFACTS_BUCKET,
  getSupabaseAdmin,
} from '../../api/_lib/supabaseAdmin';
import { brandSelectionColumns, parseBrandSelection } from '../../src/lib/brandSelection';
import { titleFromPrompt } from '../../src/lib/createFlow';
import { assertGenerateInputCharLimit } from '../../src/lib/generation/assertGenerateInputCharLimit';
import { isGenerationError, toSafeGenerationFailure } from '../../src/lib/generation/errors';
import { parseGenerateFormData } from '../../src/lib/generation/parseGenerateFormData';
import {
  buildGenerationInputPath,
  serializeGenerateInput,
} from '../../src/lib/generation/workflowPayload';
import { DEFAULT_PROJECT_ACCENT } from '../../src/lib/projectCatalog';
import { projectTypeFromArtboard } from '../../src/lib/projectTypeFromArtboard';
import { generationWorkflow } from '../../src/workflows/generation';
import {
  authenticateRequest,
  creditsHeader,
  aiGuardResponse,
  json,
  publicErrorMessage,
} from '../lib/http';

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }
  const { user } = auth;

  let projectId: string | undefined;
  let jobId: string | undefined;
  let creditsDebited = false;
  let reservedCredits = 0;

  try {
    const input = await parseGenerateFormData(await event.req.formData());
    if (!input.prompt.trim() && input.files.length === 0) {
      return json(
        { code: 'NO_INPUT', message: 'Add a prompt or upload a supported data file.' },
        400,
      );
    }
    assertGenerateInputCharLimit(input);
    await assertAiRateLimit(user.id, 'compose_pages');
    await assertPromptAllowed(input.prompt);

    reservedCredits = creditCostFor(
      'compose_pages',
      composeReservedPages(input.pageCount),
    );
    const balance = await spendCredits(user.id, reservedCredits);
    creditsDebited = true;

    const admin = getSupabaseAdmin();
    const projectType = input.artboard
      ? projectTypeFromArtboard(input.artboard)
      : input.pageCount === 1
        ? 'poster'
        : 'presentation';
    const brandColumns = brandSelectionColumns(
      parseBrandSelection(input.brandKind, input.brandId),
    );
    const { data: project, error: projectError } = await admin
      .from('projects')
      .insert({
        accent: DEFAULT_PROJECT_ACCENT,
        name: titleFromPrompt(input.prompt),
        page_count: input.pageCount === 'auto' ? 1 : input.pageCount,
        source: 'ai',
        status: 'generating',
        thumbnail: projectType === 'presentation' ? 'deck' : 'market',
        type: projectType,
        user_id: user.id,
        ...brandColumns,
      })
      .select('id')
      .single();
    if (projectError || !project) {
      throw new Error(
        `Could not create generation project (${projectType}): ${projectError?.message ?? 'missing row'}`,
      );
    }
    projectId = String(project.id);

    const { data: job, error: jobError } = await admin
      .from('generation_jobs')
      .insert({
        progress: 0,
        project_id: projectId,
        reserved_credits: reservedCredits,
        stage: 'queued',
        status: 'queued',
        user_id: user.id,
      })
      .select('id')
      .single();
    if (jobError || !job) {
      throw new Error(
        `Could not create generation job: ${jobError?.message ?? 'missing row'}`,
      );
    }
    const createdJobId = String(job.id);
    jobId = createdJobId;

    const inputPath = buildGenerationInputPath(user.id, createdJobId);
    const { error: uploadError } = await admin.storage
      .from(GENERATION_ARTIFACTS_BUCKET)
      .upload(inputPath, serializeGenerateInput(input), {
        contentType: 'application/json',
        upsert: true,
      });
    if (uploadError) {
      throw new Error(`Could not store generation input: ${uploadError.message}`);
    }

    const run = await start(generationWorkflow, [
      {
        inputPath,
        jobId: createdJobId,
        projectId,
        reservedCredits,
        userId: user.id,
      },
    ]);

    console.info('[api/generate] Workflow enqueued', {
      jobId: createdJobId,
      projectId,
      reservedCredits,
      runId: run.runId,
      userId: user.id,
    });
    return json(
      { jobId: createdJobId, projectId, runId: run.runId },
      202,
      creditsHeader(balance),
    );
  } catch (error) {
    const guarded = aiGuardResponse(error);
    if (guarded) {
      return guarded;
    }

    const safeFailure = toSafeGenerationFailure(error);
    const admin = getSupabaseAdmin();
    if (jobId) {
      await settleComposeCredits({
        actualPages: null,
        errorCode: safeFailure.code,
        failureStage: 'before_start',
        jobId,
        success: false,
        userId: user.id,
        warnings: [],
      }).catch((settlementError) => {
        console.error('[api/generate] Pre-start settlement failed', {
          error:
            process.env.NODE_ENV === 'production'
              ? 'COMPOSE_SETTLEMENT_FAILED'
              : settlementError,
          jobId,
        });
      });
    } else if (creditsDebited) {
      await refundCredits(user.id, reservedCredits);
      await logAiRequest({
        creditsSpent: 0,
        errorCode: safeFailure.code,
        errorMessage: safeFailure.message,
        quantity: 0,
        status: 'failed',
        type: 'compose_pages',
        userId: user.id,
      });
      if (projectId) {
        await admin.from('projects').update({ status: 'failed' }).eq('id', projectId);
      }
    }

    console.error('[api/generate] Failed to enqueue workflow', {
      error: process.env.NODE_ENV === 'production' ? safeFailure.code : error,
      jobId,
      projectId,
      userId: user.id,
    });
    return json(
      {
        code: safeFailure.code,
        message: publicErrorMessage(error, safeFailure.message),
      },
      isGenerationError(error) ? error.status : 500,
    );
  }
});
