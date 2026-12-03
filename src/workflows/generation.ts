/**
 * Durable AI Compose workflow: plan → per-page blueprint/draft/assets → compose.
 * Author: Mike
 */
import {
  claimComposeJob,
  composeSettlementDelta,
  settleComposeCredits,
} from '../../api/_lib/credits';
import {
  CANVAS_DOCUMENTS_BUCKET,
  GENERATION_ARTIFACTS_BUCKET,
  canvasDocumentPath,
  getSupabaseAdmin,
} from '../../api/_lib/supabaseAdmin';
import { resolveArtboardSize } from '../lib/generation/artboard';
import { generatePageBlueprint } from '../lib/generation/blueprintGen';
import { resolvedBrandFromPayload } from '../lib/generation/brandPrompt';
import { compileCanvasDraft, resolveDraftAssetFrame } from '../lib/generation/compileCanvasDraft';
import { createCreationPlan } from '../lib/generation/creationPlan';
import { toSafeGenerationFailure } from '../lib/generation/errors';
import { removeGenerationJobArtifacts } from '../lib/generation/generationArtifacts';
import { ingestFiles } from '../lib/generation/ingest';
import {
  buildProjectFromCreationPlan,
  composeCreationDocument,
} from '../lib/generation/pageComposer';
import { buildDataProfile } from '../lib/generation/profile';
import { reconstructCanvasDraft } from '../lib/generation/reconstructCanvasDraft';
import { resolveCanvasAssets } from '../lib/generation/resolveCanvasAssets';
import type { CreationPlan, GenerateInput } from '../lib/generation/types';
import {
  buildGenerationContextPath,
  buildGenerationDraftPath,
  buildGenerationPagePath,
  deserializeGenerateInput,
} from '../lib/generation/workflowPayload';
import { embedUsedUploadedBrandFonts } from '../lib/fonts';
import type { CanvasSlide } from '../lib/canvasModel';

export type GenerationWorkflowInput = {
  inputPath: string;
  jobId: string;
  projectId: string;
  reservedCredits: number;
  userId: string;
};

type GenerationContext = {
  artboard: { width: number; height: number };
  plan: CreationPlan;
  warnings: string[];
};

async function claimGenerationStep(params: GenerationWorkflowInput): Promise<boolean> {
  'use step';
  return claimComposeJob({
    jobId: params.jobId,
    userId: params.userId,
  });
}

claimGenerationStep.maxRetries = 3;

async function updateJobProgress(
  jobId: string,
  patch: {
    error_code?: string | null;
    error_message?: string | null;
    progress?: number;
    stage?: string;
    status?: 'queued' | 'running' | 'succeeded' | 'failed';
    warnings?: string[];
  },
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from('generation_jobs').update(patch).eq('id', jobId);
  if (error) {
    throw new Error(`Failed to update generation job: ${error.message}`);
  }
}

async function loadGenerateInput(inputPath: string): Promise<GenerateInput> {
  const admin = getSupabaseAdmin();
  const { data: inputBlob, error: downloadError } = await admin.storage
    .from(GENERATION_ARTIFACTS_BUCKET)
    .download(inputPath);
  if (downloadError || !inputBlob) {
    throw new Error(
      `Failed to load generation input: ${downloadError?.message ?? 'missing input payload'}`,
    );
  }
  return deserializeGenerateInput(await inputBlob.text());
}

async function saveJsonArtifact(path: string, value: unknown): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin.storage.from(GENERATION_ARTIFACTS_BUCKET).upload(
    path,
    JSON.stringify(value),
    { contentType: 'application/json', upsert: true },
  );
  if (error) {
    throw new Error(`Failed to store generation artifact: ${error.message}`);
  }
}

async function loadJsonArtifact<T>(path: string): Promise<T> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.storage.from(GENERATION_ARTIFACTS_BUCKET).download(path);
  if (error || !data) {
    throw new Error(`Failed to load generation artifact: ${error?.message ?? 'missing'}`);
  }
  return JSON.parse(await data.text()) as T;
}

async function planGenerationStep(
  params: GenerationWorkflowInput,
): Promise<{ contextPath: string; pageCount: number }> {
  'use step';

  console.info('[generationWorkflow] Planning', {
    jobId: params.jobId,
    projectId: params.projectId,
  });

  await updateJobProgress(params.jobId, {
    error_code: null,
    error_message: null,
    progress: 5,
    stage: 'ingesting',
    status: 'running',
  });

  const input = await loadGenerateInput(params.inputPath);
  if (!input.prompt.trim() && input.files.length === 0) {
    throw new Error('Add a prompt or upload a supported data file.');
  }

  const { datasets, textArtifacts } = await ingestFiles(input.files);
  const profile = buildDataProfile(datasets, textArtifacts);

  await updateJobProgress(params.jobId, { progress: 10, stage: 'planning', status: 'running' });
  const plan = await createCreationPlan(profile, input);
  const artboard = resolveArtboardSize(input.aspectRatio, plan.projectType, input.artboard);

  const warnings: string[] = [];
  if (!profile.hasRealData && input.files.length === 0) {
    warnings.push('No dataset was attached. Chart values are illustrative sample data.');
  }

  const context: GenerationContext = { artboard, plan, warnings };
  const contextPath = buildGenerationContextPath(params.userId, params.jobId);
  await saveJsonArtifact(contextPath, context);

  const pageCount = Math.max(1, plan.pages.length);
  if (input.pageCount === 'auto' && pageCount > 6) {
    throw new Error('Auto Compose cannot generate more than 6 pages.');
  }
  composeSettlementDelta(params.reservedCredits, pageCount);

  await updateJobProgress(params.jobId, { progress: 25, stage: 'planning', status: 'running' });
  return { contextPath, pageCount };
}

planGenerationStep.maxRetries = 1;

async function generatePageStep(
  params: GenerationWorkflowInput,
  pageNumber: number,
  pageCount: number,
): Promise<{ pagePath: string; warnings: string[] }> {
  'use step';

  const input = await loadGenerateInput(params.inputPath);
  const context = await loadJsonArtifact<GenerationContext>(
    buildGenerationContextPath(params.userId, params.jobId),
  );
  const page = context.plan.pages.find((entry) => entry.page === pageNumber);
  if (!page) {
    throw new Error(`Missing page plan for page ${pageNumber}`);
  }

  const index = pageNumber - 1;
  console.info('[generationWorkflow] Generating page', {
    jobId: params.jobId,
    pageNumber,
  });

  await updateJobProgress(params.jobId, {
    progress: 30 + Math.round((index / pageCount) * 50),
    stage: 'generating_blueprints',
    status: 'running',
  });

  const blueprint = await generatePageBlueprint({
    artboard: context.artboard,
    input,
    jobId: params.jobId,
    page,
    projectType: context.plan.projectType,
    userId: params.userId,
  });

  await updateJobProgress(params.jobId, {
    progress: 35 + Math.round((index / pageCount) * 50),
    stage: 'reconstructing_layouts',
    status: 'running',
  });

  const draft = await reconstructCanvasDraft({
    artboard: context.artboard,
    blueprintPath: blueprint.path,
    input,
    page,
  });
  const draftPath = buildGenerationDraftPath(params.userId, params.jobId, pageNumber);
  await saveJsonArtifact(draftPath, draft);

  await updateJobProgress(params.jobId, {
    progress: 45 + Math.round((index / pageCount) * 50),
    stage: 'generating_assets',
    status: 'running',
  });

  const { resolved, warnings: assetWarnings } = await resolveCanvasAssets({
    assets: draft.assets,
    jobId: params.jobId,
    projectType: context.plan.projectType,
    userId: params.userId,
    resolveFrame: (asset) => resolveDraftAssetFrame(draft, asset, context.artboard),
  });

  const { slide, warnings: compileWarnings } = compileCanvasDraft({
    artboard: context.artboard,
    draft,
    pageIndex: index,
    pageName: page.name ?? page.headline ?? `Page ${pageNumber}`,
    resolvedAssets: resolved,
  });

  const warnings = [...assetWarnings, ...compileWarnings].map(
    (message) => `Page ${pageNumber}: ${message}`,
  );
  const pagePath = buildGenerationPagePath(params.userId, params.jobId, pageNumber);
  await saveJsonArtifact(pagePath, { slide, warnings });

  await updateJobProgress(params.jobId, {
    progress: 30 + Math.round((pageNumber / pageCount) * 60),
    stage: `page_${pageNumber}_of_${pageCount}`,
    status: 'running',
  });

  return { pagePath, warnings };
}

generatePageStep.maxRetries = 1;

async function composeAndPersistStep(
  params: GenerationWorkflowInput,
  pageCount: number,
): Promise<{
  documentPath: string;
  pageCount: number;
  project: {
    accent: string;
    name: string;
    pageCount: number;
    thumbnail: string;
    type: string;
  };
  warnings: string[];
}> {
  'use step';

  const input = await loadGenerateInput(params.inputPath);
  const context = await loadJsonArtifact<GenerationContext>(
    buildGenerationContextPath(params.userId, params.jobId),
  );

  await updateJobProgress(params.jobId, {
    progress: 92,
    stage: 'composing',
    status: 'running',
  });

  const slides: CanvasSlide[] = [];
  const warnings = [...context.warnings];

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const pagePath = buildGenerationPagePath(params.userId, params.jobId, pageNumber);
    const pagePayload = await loadJsonArtifact<{ slide: CanvasSlide; warnings: string[] }>(
      pagePath,
    );
    slides.push(pagePayload.slide);
    warnings.push(...pagePayload.warnings);
  }

  let canvasDocument = composeCreationDocument(context.plan, slides, input);
  const brand = resolvedBrandFromPayload(input.brand, {
    id: input.brandId,
    kind: input.brandKind,
  });
  if (brand?.fonts?.length) {
    canvasDocument = embedUsedUploadedBrandFonts(canvasDocument, brand.fonts);
  }

  const project = buildProjectFromCreationPlan(context.plan, input, params.projectId);
  const documentPath = canvasDocumentPath(params.userId, params.projectId);
  const admin = getSupabaseAdmin();

  const { error: uploadError } = await admin.storage
    .from(CANVAS_DOCUMENTS_BUCKET)
    .upload(documentPath, JSON.stringify(canvasDocument), {
      contentType: 'application/json',
      upsert: true,
    });
  if (uploadError) {
    throw new Error(`Failed to store canvas document: ${uploadError.message}`);
  }

  const actualPageCount = Math.max(1, slides.length);
  return {
    documentPath,
    pageCount: actualPageCount,
    project: {
      accent: project.accent,
      name: project.name,
      pageCount: actualPageCount,
      thumbnail: project.thumbnail,
      type: project.type,
    },
    warnings,
  };
}

composeAndPersistStep.maxRetries = 1;

async function cleanupJobArtifactsStep(params: GenerationWorkflowInput): Promise<void> {
  'use step';
  try {
    await removeGenerationJobArtifacts(params.userId, params.jobId);
  } catch (error) {
    console.warn('[generationWorkflow] Artifact cleanup failed', {
      error: error instanceof Error ? error.message : String(error),
      jobId: params.jobId,
    });
  }
}

cleanupJobArtifactsStep.maxRetries = 0;

async function finalizeGenerationSuccessStep(
  params: GenerationWorkflowInput,
  composed: Awaited<ReturnType<typeof composeAndPersistStep>>,
): Promise<void> {
  'use step';
  const admin = getSupabaseAdmin();
  const { error: projectError } = await admin
    .from('projects')
    .update({
      accent: composed.project.accent,
      document_path: composed.documentPath,
      name: composed.project.name,
      page_count: composed.project.pageCount,
      thumbnail: composed.project.thumbnail,
      type: composed.project.type,
    })
    .eq('id', params.projectId)
    .eq('user_id', params.userId)
    .eq('status', 'generating');
  if (projectError) {
    throw new Error(`Failed to update generated project: ${projectError.message}`);
  }

  await settleComposeCredits({
    actualPages: composed.pageCount,
    errorCode: null,
    failureStage: 'workflow',
    jobId: params.jobId,
    success: true,
    userId: params.userId,
    warnings: composed.warnings,
  });
}

finalizeGenerationSuccessStep.maxRetries = 3;

async function finalizeGenerationFailureStep(
  params: GenerationWorkflowInput,
  code: string,
  message: string,
): Promise<void> {
  'use step';

  await settleComposeCredits({
    actualPages: null,
    errorCode: code,
    failureStage: 'workflow',
    jobId: params.jobId,
    success: false,
    userId: params.userId,
    warnings: [],
  });

  try {
    await removeGenerationJobArtifacts(params.userId, params.jobId, { keepInput: true });
  } catch {
    // best-effort
  }
}

finalizeGenerationFailureStep.maxRetries = 3;

export async function generationWorkflow(params: GenerationWorkflowInput): Promise<void> {
  'use workflow';

  try {
    const claimed = await claimGenerationStep(params);
    if (!claimed) {
      return;
    }
    const { pageCount } = await planGenerationStep(params);
    await Promise.all(
      Array.from({ length: pageCount }, (_, index) =>
        generatePageStep(params, index + 1, pageCount),
      ),
    );
    const composed = await composeAndPersistStep(params, pageCount);
    await finalizeGenerationSuccessStep(params, composed);
    await cleanupJobArtifactsStep(params);
  } catch (error) {
    const failure = toSafeGenerationFailure(error);
    console.error('[generationWorkflow] Workflow failed', {
      error: process.env.NODE_ENV === 'production' ? failure.code : error,
      jobId: params.jobId,
      projectId: params.projectId,
    });
    await finalizeGenerationFailureStep(params, failure.code, failure.message);
    throw error;
  }
}
