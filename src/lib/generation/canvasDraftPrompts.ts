import { canvasDraftReferenceMarkdown } from './canvasDraftReference';
import type { CreationPagePlan, GenerateInput } from './types';
import { buildBrandPromptContext } from './brandPrompt';
import { styleOptions } from '../../data/composerOptions';

/**
 * Prompts for vision reconstruction of a page blueprint into a CanvasDraft.
 * Author: Mike
 */

export function buildCanvasDraftReferencePrompt(): string {
  return [
    'CANVAS FIELD REFERENCE — field meanings. The response schema decides the shape; where they disagree, follow the schema.',
    '',
    canvasDraftReferenceMarkdown.trim(),
  ].join('\n\n');
}

export function buildCanvasDraftSystemPrompt(): string {
  return [
    'You reconstruct ONE editable canvas page from a full-page design blueprint image.',
    'The blueprint is a visual reference only: match layout, hierarchy, colors, and style.',
    'CreationPlan page data is the ONLY source of truth for copy and numbers — never invent factual numbers, never prefer OCR of the blueprint over plan data, and never replace plan figures with "no data" / "not provided" copy.',
    'Return a CanvasDraft JSON object only: { background?, elements, assets }.',
    'Do NOT emit artboard, slide id/name, document wrapper, selection, displaySettings, or fontAssets.',
    'The blueprint has the SAME aspect ratio as the canvas: read each frame as a fraction of the blueprint width/height, then multiply by the canvas pixels. Never copy blueprint pixel coordinates.',
    'Image src values MUST be asset:<id> and every id MUST appear in assets[].',
    'Nested JSON only: never send background/elements/assets as a JSON string.',
    'Omit compiler-filled fields when possible (name, rotation, chart title/seriesLabel/palette, image alt).',
    'Preserve the blueprint COMPOSITION faithfully: the same focal point, element scale, asymmetry, overlaps, edge bleeds and full-bleed imagery. Do not normalize it into a margin + single column + top-to-bottom stack.',
    'If the blueprint has a photo/illustration covering the whole frame, rebuild it as background.image (asset target background); if it bleeds off an edge or fills a half, give the image element that same large frame.',
    'Keep atmosphere-carrying visuals (background imagery, large illustrations, color fields, translucent panels). Drop only tiny meaningless specks.',
  ].join('\n');
}

function styleLabelFor(input: GenerateInput): string | null {
  return (
    styleOptions.find((option) => option.value === input.styleId)?.label ?? input.styleId ?? null
  );
}

export function buildCanvasDraftUserPrompt(params: {
  artboard: { width: number; height: number };
  input: GenerateInput;
  page: CreationPagePlan;
}): string {
  const { artboard, input, page } = params;
  return JSON.stringify(
    {
      artboard: {
        width: artboard.width,
        height: artboard.height,
        note: `Canvas is exactly ${artboard.width}x${artboard.height} px. The blueprint shares this aspect ratio, so map every frame by fraction: x = leftFraction * ${artboard.width}, y = topFraction * ${artboard.height}. Every frame must satisfy x+width <= ${artboard.width} and y+height <= ${artboard.height}.`,
      },
      page: {
        page: page.page,
        description: page.description ?? page.prompt,
        headline: page.headline ?? null,
        subheadline: page.subheadline ?? null,
        coreMessage: page.coreMessage ?? null,
        themeDirection: page.prompt,
        layout: page.layout ?? null,
        data: page.data,
      },
      outputLanguage: input.languageLabel,
      brand: buildBrandPromptContext(input),
      style: styleLabelFor(input),
      userPrompt: input.prompt,
      rules: [
        'Match the blueprint visually (layout, hierarchy, colors, key shapes, image sizes and positions) by proportion, not by copying blueprint pixels.',
        'page.layout names the intended composition; when the blueprint is ambiguous, resolve it toward that layout.',
        'Fill text/chart numbers from page.* / page.data only. Render those figures; do not write that the user failed to attach data.',
        'Declare each photo/illustration/icon region in assets[] with a clear prompt/query.',
        'For every icon asset give `query` plus up to 9 `queryFallbacks` in Iconify kebab-case (hyphen-separated, lowercase, like `trending-up` / `address-book` / `arrow-up`), ordered most to least similar. They are searched on Iconify in order before we pay to generate an icon.',
        'Model every structural, data-bearing and atmosphere-carrying element; drop only tiny meaningless specks.',
      ],
    },
    null,
    2,
  );
}

export function buildCanvasDraftRetryPrompt(originalPrompt: string, failure: string): string {
  return [
    originalPrompt,
    '',
    'Previous attempt failed schema validation. Fix ONLY the listed issues. Keep the same visual intent.',
    'Do not stringify nested objects. Keep every image src as asset:<id> with a matching assets[] entry.',
    'Validation errors:',
    failure,
  ].join('\n');
}
