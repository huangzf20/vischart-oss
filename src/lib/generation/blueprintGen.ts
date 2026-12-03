/**
 * Generate a full-page visual blueprint with BLUEPRINT_IMAGE_MODEL and store it for the
 * vision reconstruction step.
 * Author: Mike
 */
import type { ProjectType } from '../projectCatalog';
import {
  ARTBOARD_PRESET_GROUPS,
  findMatchingPreset,
  findMatchingPresetInGroups,
} from '../artboardPresets';
import { brandGuidelinesToText } from '../brandModel';
import { styleOptions } from '../../data/composerOptions';
import { BLUEPRINT_IMAGE_MODEL } from './imageModels';
import { generateImageAsset } from './imageGen';
import { GenerationError } from './errors';
import { aspectRatioFromSize, parseImageSizeLabel, resolveArtboardImageSize } from './artboard';
import { buildBrandPromptContext } from './brandPrompt';
import { fallbackLayoutArchetype, layoutArchetypeBrief } from './layoutArchetypes';
import {
  buildGenerationBlueprintPath,
  downloadGenerationBytes,
  generationArtifactExists,
  uploadGenerationBytes,
} from './generationArtifacts';
import type { CreationPagePlan, GenerateInput } from './types';

const LOG_PREFIX = '[blueprintGen]';

export type GeneratePageBlueprintParams = {
  artboard: { width: number; height: number };
  input: GenerateInput;
  jobId: string;
  page: CreationPagePlan;
  projectType: ProjectType;
  userId: string;
};

export type PageBlueprintResult = {
  height: number;
  mediaType: string;
  path: string;
  width: number;
};

const ARTBOARD_MATCH_DPI = 96;

function promptField(label: string, value: string | null | undefined): string {
  const text = value?.trim() ?? '';
  return text ? `${label}\n${text}` : '';
}

function canvasFormatName(
  artboard: { width: number; height: number },
  projectType?: ProjectType,
): string | null {
  const preferredGroup = projectType
    ? ARTBOARD_PRESET_GROUPS.find((group) => group.id === projectType)
    : undefined;
  const preset = preferredGroup
    ? (findMatchingPresetInGroups(artboard, ARTBOARD_MATCH_DPI, [preferredGroup]) ??
      findMatchingPreset(artboard, ARTBOARD_MATCH_DPI))
    : findMatchingPreset(artboard, ARTBOARD_MATCH_DPI);
  if (!preset) {
    return null;
  }

  const group = ARTBOARD_PRESET_GROUPS.find((item) => item.id === preset.group);
  if (!group) {
    return preset.label;
  }

  const haystack = preset.label.toLowerCase();
  if (haystack.includes(group.label.toLowerCase()) || haystack.includes(group.id)) {
    return preset.label;
  }
  return `${group.label} ${preset.label}`;
}

export function buildBlueprintImagePrompt(
  page: CreationPagePlan,
  input: GenerateInput,
  artboard: { width: number; height: number },
  projectType?: ProjectType,
): string {
  const styleLabel =
    styleOptions.find((option) => option.value === input.styleId)?.label ?? input.styleId ?? null;
  const aspectRatio = aspectRatioFromSize(artboard.width, artboard.height);
  const guidelines = input.brand ? brandGuidelinesToText(input.brand.guidelines) : '';
  const canvasFormat = canvasFormatName(artboard, projectType);
  const canvasNoun = canvasFormat ?? 'data poster / slide';
  const brandContext = buildBrandPromptContext(input);
  const layout = page.layout ?? fallbackLayoutArchetype(page.page - 1);

  return [
    `Design a complete finished ${canvasNoun} filling the entire ${artboard.width}x${artboard.height} px frame edge to edge.`,
    promptField(
      'Canvas format',
      canvasFormat
        ? `${canvasFormat}\nDesign for that real-world surface, not a generic poster.`
        : '',
    ),
    `The frame is exactly ${aspectRatio} (${artboard.width}:${artboard.height}). Compose for that proportion: full bleed on all four edges, no outer margin band, no letterbox bars, no page-in-page mockup, no rounded page corners, no drop shadow around the page.`,
    'This is a VISUAL BLUEPRINT for an editable canvas reconstruction: a finished, art-directed design with headline, supporting copy and data visuals.',
    'Readable typography and chart marks are OK in this blueprint (they will be re-built as editable elements later).',
    promptField('Composition', layoutArchetypeBrief(layout)),
    'Avoid the generic infographic template: do NOT put the title in the top-left with a small picture box in the top-right and charts stacked underneath. Imagery is either large and integrated (full-bleed, edge-bleeding, or behind the content) or absent — never a small inset rectangle.',
    'Build a clear focal point and visual hierarchy with scale contrast: one dominant element, then secondary, then detail.',
    'No meaningless decoration: no confetti, sparkles, random floating geometry, watermarks, ornamental frames, or stock-photo collages.',
    'Let the brand and canvas format set color, texture, lighting, and imagery. Do not flatten every design into a 2-4 color corporate poster.',
    'Every graphic must carry meaning (data, subject matter, or hierarchy). If an element is only there to fill space, leave the space empty instead.',
    promptField('Page theme', page.prompt),
    promptField('Story', page.description),
    promptField('Headline direction', page.headline),
    promptField('Subheadline direction', page.subheadline),
    promptField(
      'Data themes on this page',
      page.data.length > 0
        ? `Render illustrative charts/numbers matching these concepts.\n${JSON.stringify(page.data).slice(0, 1200)}`
        : '',
    ),
    promptField('Visual style', styleLabel),
    promptField('Brand guidelines', guidelines),
    promptField('Brand guidance', brandContext ? JSON.stringify(brandContext) : ''),
    promptField('Overall brief', input.prompt),
    promptField('Output language for any visible text', input.languageLabel),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Generate (or reuse) the page blueprint PNG at a deterministic job path.
 */
export async function generatePageBlueprint(
  params: GeneratePageBlueprintParams,
): Promise<PageBlueprintResult> {
  const path = buildGenerationBlueprintPath(params.userId, params.jobId, params.page.page);
  // Deterministic from the artboard, so a reused artifact reports the same size.
  const size = resolveArtboardImageSize(params.artboard);
  const pixels = parseImageSizeLabel(size) ?? {
    width: params.artboard.width,
    height: params.artboard.height,
  };

  if (await generationArtifactExists(path)) {
    console.info(`${LOG_PREFIX} Reusing existing blueprint`, { path });
    const existing = await downloadGenerationBytes(path);
    return {
      path,
      mediaType: existing.contentType || 'image/png',
      width: pixels.width,
      height: pixels.height,
    };
  }

  const aspectRatio = aspectRatioFromSize(params.artboard.width, params.artboard.height);
  const prompt = buildBlueprintImagePrompt(
    params.page,
    params.input,
    params.artboard,
    params.projectType,
  );

  console.info(`${LOG_PREFIX} Generating blueprint`, {
    page: params.page.page,
    artboard: params.artboard,
    aspectRatio,
    size,
    model: BLUEPRINT_IMAGE_MODEL,
  });

  const image = await generateImageAsset({
    aspectRatio,
    model: BLUEPRINT_IMAGE_MODEL,
    projectType: params.projectType,
    prompt,
    quality: '1k',
    size,
  });

  if (!image) {
    throw new GenerationError(
      'IMAGE_FAILED',
      `Blueprint generation failed for page ${params.page.page}.`,
      502,
    );
  }

  const bytes = Buffer.from(image.base64, 'base64');
  await uploadGenerationBytes({
    bytes,
    contentType: image.mediaType || 'image/png',
    path,
  });

  return {
    path,
    mediaType: image.mediaType || 'image/png',
    width: pixels.width,
    height: pixels.height,
  };
}
