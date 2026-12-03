import { embedUsedUploadedBrandFonts } from '../fonts';
import type { BrandFont } from '../brandModel';
import { resolveArtboardSize } from './artboard';
import { generatePageBlueprint } from './blueprintGen';
import { compileCanvasDraft } from './compileCanvasDraft';
import { createCreationPlan } from './creationPlan';
import { GenerationError } from './errors';
import { ingestFiles } from './ingest';
import { buildProjectFromCreationPlan, composeCreationDocument } from './pageComposer';
import { buildDataProfile } from './profile';
import { reconstructCanvasDraft } from './reconstructCanvasDraft';
import { resolveCanvasAssets } from './resolveCanvasAssets';
import { resolveDraftAssetFrame } from './compileCanvasDraft';
import { resolvedBrandFromPayload } from './brandPrompt';
import type { GenerateInput, GenerateResult, GenerationProgress } from './types';

function createGenerationId(): string {
  return `gen_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export type RunPipelineOptions = {
  onProgress?: (progress: GenerationProgress) => void | Promise<void>;
  /** Pre-created project row id so the result matches the async job. */
  projectId?: string;
  /** Owning user — required to persist generated images as user assets. */
  userId?: string;
  /** Generation job id for user_assets.job_id linkage and blueprint storage. */
  jobId?: string;
};

/**
 * Creation flow (blueprint rebuild):
 * 1. Plan every page's data / narrative.
 * 2. Per page: image-model blueprint → vision CanvasDraft → resolve assets → compile slide.
 * 3. Compose CanvasDocument and embed used Brand upload fonts.
 * Author: Mike
 */
export async function runGenerationPipeline(
  input: GenerateInput,
  options: RunPipelineOptions = {},
): Promise<GenerateResult> {
  const report = async (stage: string, progress: number) => {
    await options.onProgress?.({ stage, progress });
  };

  if (!input.prompt.trim() && input.files.length === 0) {
    throw new GenerationError('NO_INPUT', 'Add a prompt or upload a supported data file.');
  }

  if (!options.userId || !options.jobId) {
    throw new GenerationError(
      'GENERATION_FAILED',
      'Generation requires userId and jobId for asset storage.',
      500,
    );
  }

  await report('ingesting', 5);
  const { datasets, textArtifacts } = await ingestFiles(input.files);
  const profile = buildDataProfile(datasets, textArtifacts);

  await report('planning', 10);
  const plan = await createCreationPlan(profile, input);
  await report('planning', 25);

  const warnings: string[] = [];
  const generationId = createGenerationId();

  if (!profile.hasRealData && input.files.length === 0) {
    warnings.push('No dataset was attached. Chart values are illustrative sample data.');
  }

  const artboard = resolveArtboardSize(input.aspectRatio, plan.projectType, input.artboard);
  const brand = resolvedBrandFromPayload(input.brand, {
    id: input.brandId,
    kind: input.brandKind,
  });

  const pageCount = Math.max(plan.pages.length, 1);
  let completedPages = 0;

  const pageResults = await Promise.all(
    plan.pages.map(async (page, index) => {
      await report('generating_blueprints', 30);
      const blueprint = await generatePageBlueprint({
        artboard,
        input,
        jobId: options.jobId!,
        page,
        projectType: plan.projectType,
        userId: options.userId!,
      });

      await report('reconstructing_layouts', 45);
      const draft = await reconstructCanvasDraft({
        artboard,
        blueprintPath: blueprint.path,
        input,
        page,
      });

      await report('generating_assets', 60);
      const { resolved, warnings: assetWarnings } = await resolveCanvasAssets({
        assets: draft.assets,
        jobId: options.jobId!,
        projectType: plan.projectType,
        userId: options.userId!,
        resolveFrame: (asset) => resolveDraftAssetFrame(draft, asset, artboard),
      });

      const { slide, warnings: compileWarnings } = compileCanvasDraft({
        artboard,
        draft,
        pageIndex: index,
        pageName: page.name ?? page.headline ?? `Page ${index + 1}`,
        resolvedAssets: resolved,
      });

      completedPages += 1;
      const pageProgress = 30 + Math.round((completedPages / pageCount) * 60);
      await report(`page_${completedPages}_of_${pageCount}`, pageProgress);

      return {
        slide,
        warnings: [...assetWarnings, ...compileWarnings].map(
          (message) => `Page ${index + 1}: ${message}`,
        ),
      };
    }),
  );

  for (const result of pageResults) {
    warnings.push(...result.warnings);
  }

  await report('composing', 95);
  let canvasDocument = composeCreationDocument(
    plan,
    pageResults.map((result) => result.slide),
    input,
  );

  const brandFonts: BrandFont[] = brand?.fonts ?? [];
  if (brandFonts.length > 0) {
    canvasDocument = embedUsedUploadedBrandFonts(canvasDocument, brandFonts);
  }

  const project = buildProjectFromCreationPlan(plan, input, options.projectId);

  await report('done', 100);

  return {
    project,
    canvasDocument,
    meta: {
      generationId,
      warnings,
    },
  };
}
