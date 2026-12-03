/**
 * Compile a CanvasDraft + resolved asset map into a runtime CanvasSlide.
 * Author: Mike
 */
import type { CanvasElement, CanvasSlide, SlideBackground } from '../canvasModel';
import {
  completeCanvasDraftElement,
  draftAssetIdFromSrc,
  type CanvasDraft,
  type CanvasDraftAsset,
} from './canvasDraftSchema';
import { describeFramesOutsideArtboard } from './frameBounds';
import { CANVAS_ASSET_PLACEHOLDER_SRC } from './resolveCanvasAssets';

export type CompileCanvasDraftParams = {
  artboard: { width: number; height: number };
  draft: CanvasDraft;
  pageIndex: number;
  pageName?: string;
  resolvedAssets: Map<string, string>;
};

export type CompileCanvasDraftResult = {
  slide: CanvasSlide;
  warnings: string[];
};

function replaceAssetSrc(src: string, resolved: Map<string, string>): string {
  const assetId = draftAssetIdFromSrc(src);
  if (!assetId) {
    return src;
  }
  return resolved.get(assetId) ?? CANVAS_ASSET_PLACEHOLDER_SRC;
}

function bakeBackground(
  draft: CanvasDraft,
  resolved: Map<string, string>,
): SlideBackground | undefined {
  if (!draft.background) {
    return undefined;
  }
  return {
    ...draft.background,
    ...(draft.background.image
      ? {
          image: {
            ...draft.background.image,
            src: replaceAssetSrc(draft.background.image.src, resolved),
          },
        }
      : {}),
  };
}

export function resolveDraftAssetFrame(
  draft: CanvasDraft,
  asset: CanvasDraftAsset,
  artboard: { width: number; height: number },
): { width: number; height: number } {
  if (asset.target.kind === 'background') {
    return { width: artboard.width, height: artboard.height };
  }
  const elementId = asset.target.elementId;
  const element = draft.elements.find((entry) => entry.id === elementId);
  if (element) {
    return { width: element.width, height: element.height };
  }
  return { width: artboard.width, height: artboard.height };
}

/**
 * Bake assets into a page slide. Geometry must already be valid (schema + compile gate).
 */
export function compileCanvasDraft(params: CompileCanvasDraftParams): CompileCanvasDraftResult {
  const warnings: string[] = [];
  const offenders = describeFramesOutsideArtboard(params.draft.elements, params.artboard);
  if (offenders.length > 0) {
    throw new Error(
      `Element frames do not fit the ${params.artboard.width}x${params.artboard.height} artboard: ${offenders.join('; ')}`,
    );
  }

  for (const asset of params.draft.assets) {
    if (!params.resolvedAssets.has(asset.id)) {
      params.resolvedAssets.set(asset.id, CANVAS_ASSET_PLACEHOLDER_SRC);
      warnings.push(`Missing resolved asset "${asset.id}"; used placeholder.`);
    }
  }

  const background = bakeBackground(params.draft, params.resolvedAssets);
  const elements: CanvasElement[] = params.draft.elements.map((draftElement) => {
    const element = completeCanvasDraftElement(draftElement);
    if (element.type !== 'image') {
      return element;
    }
    return {
      ...element,
      src: replaceAssetSrc(element.src, params.resolvedAssets),
    };
  });

  const slide: CanvasSlide = {
    id: `slide-${params.pageIndex + 1}`,
    name: params.pageName ?? `Page ${params.pageIndex + 1}`,
    artboard: params.artboard,
    ...(background ? { background } : {}),
    elements,
  };

  return { slide, warnings };
}
