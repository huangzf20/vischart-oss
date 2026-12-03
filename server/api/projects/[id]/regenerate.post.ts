import { defineEventHandler } from 'nitro/h3';
import { start } from 'workflow/api';
import {
  composeReservedPages,
  creditCostFor,
  logAiRequest,
  refundCredits,
  settleComposeCredits,
  spendCredits,
} from '../../../../api/_lib/credits';
import { assertAiRateLimit } from '../../../../api/_lib/rateLimit';
import { assertPromptAllowed } from '../../../../api/_lib/promptSift';
import {
  GENERATION_ARTIFACTS_BUCKET,
  getSupabaseAdmin,
} from '../../../../api/_lib/supabaseAdmin';
import { toSafeGenerationFailure } from '../../../../src/lib/generation/errors';
import {
  buildGenerationInputPath,
  serializeGenerateInput,
} from '../../../../src/lib/generation/workflowPayload';
import { findFirstValidGenerationInput } from '../../../../src/lib/generation/generationArtifacts';
import { generationWorkflow } from '../../../../src/workflows/generation';
import {
  authenticateRequest,
  creditsHeader,
  aiGuardResponse,
  json,
} from '../../../lib/http';

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }
  const { user } = auth;
  const projectId = event.context.params?.id?.trim();
  if (!projectId) {
    return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
  }

  const admin = getSupabaseAdmin();
  let claimedProject = false;
  let creditsDebited = false;
  let jobId: string | undefined;
  let reservedCredits = 0;

  try {
    const { data: project } = await admin
      .from('projects')
      .select('id,status')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!project) {
      return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    if (project.status !== 'failed') {
      return json(
        { code: 'PROJECT_NOT_REGENERATABLE', message: 'Only failed projects can regenerate.' },
        409,
      );
    }

    const { data: previousJobs } = await admin
      .from('generation_jobs')
      .select('id')
      .eq('project_id', projectId)
      .eq('user_id', user.id)
      .eq('status', 'failed')
      .order('created_at', { ascending: false })
      .limit(20);
    const originalInput = await findFirstValidGenerationInput({
      download: (bucket, path) => admin.storage.from(bucket).download(path),
      jobIds: (previousJobs ?? []).map((job) => String(job.id)),
      userId: user.id,
    });
    if (!originalInput) {
      return json(
        { code: 'REGENERATION_INPUT_MISSING', message: 'Original generation input is unavailable.' },
        409,
      );
    }
    const input = originalInput.input;

    await assertAiRateLimit(user.id, 'compose_pages');
    await assertPromptAllowed(input.prompt);
    const { data: claimed } = await admin
      .from('projects')
      .update({ status: 'generating' })
      .eq('id', projectId)
      .eq('user_id', user.id)
      .eq('status', 'failed')
      .select('id')
      .maybeSingle();
    if (!claimed) {
      return json(
        { code: 'PROJECT_NOT_REGENERATABLE', message: 'Project regeneration already started.' },
        409,
      );
    }
    claimedProject = true;

    reservedCredits = creditCostFor(
      'compose_pages',
      composeReservedPages(input.pageCount),
    );
    const balance = await spendCredits(user.id, reservedCredits);
    creditsDebited = true;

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
        `Could not create regeneration job: ${jobError?.message ?? 'missing row'}`,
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
      throw new Error(`Could not store regeneration input: ${uploadError.message}`);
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

    console.info('[api/projects/regenerate] Workflow enqueued', {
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
    const safeFailure = toSafeGenerationFailure(error);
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
        console.error('[api/projects/regenerate] Settlement failed', {
          error:
            process.env.NODE_ENV === 'production'
              ? 'COMPOSE_SETTLEMENT_FAILED'
              : settlementError,
          jobId,
        });
      });
    } else {
      if (creditsDebited) {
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
      }
      if (claimedProject) {
        await admin
          .from('projects')
          .update({ status: 'failed' })
          .eq('id', projectId)
          .eq('user_id', user.id)
          .eq('status', 'generating');
      }
    }

    const guarded = aiGuardResponse(error);
    if (guarded) {
      return guarded;
    }
    console.error('[api/projects/regenerate] Failed to enqueue workflow', {
      error: process.env.NODE_ENV === 'production' ? safeFailure.code : error,
      jobId,
      projectId,
      userId: user.id,
    });
    return json(
      { code: safeFailure.code, message: safeFailure.message },
      500,
    );
  }
});
