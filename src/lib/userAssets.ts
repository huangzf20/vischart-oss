import type { CanvasDocument, CanvasElement, SlideBackground } from './canvasModel';
import { supabase } from './supabase';
import {
  ASSET_SRC_PREFIX,
  USER_ASSETS_BUCKET,
  assetRefKey,
  buildPublicUserAssetUrlMap,
  parseAssetSrc,
  toAssetSrc,
  type AssetRef,
} from './userAssetSrc';

export {
  ASSET_SRC_PREFIX,
  USER_ASSETS_BUCKET,
  assetRefKey,
  buildPublicUserAssetUrlMap,
  parseAssetSrc,
  toAssetSrc,
  type AssetRef,
};

export function collectAssetRefs(document: CanvasDocument): AssetRef[] {
  const seen = new Set<string>();
  const refs: AssetRef[] = [];

  const push = (src: string | undefined) => {
    if (!src) {
      return;
    }
    const ref = parseAssetSrc(src);
    if (!ref) {
      return;
    }
    const key = assetRefKey(ref);
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    refs.push(ref);
  };

  for (const slide of document.slides) {
    if (slide.background?.image) {
      push(slide.background.image.src);
    }
    for (const element of slide.elements) {
      if (element.type === 'image') {
        push(element.src);
      }
      if (element.type === 'shape') {
        push(element.fillImage?.src);
      }
    }
  }

  return refs;
}

/** Resolved URL for whichever image an element paints, if any. */
export function resolveElementDisplaySrc(
  element: CanvasElement,
  urlMap: Record<string, string>,
): string | undefined {
  if (element.type === 'image') {
    return resolveDisplaySrc(element.src, urlMap);
  }
  if (element.type === 'shape' && element.fillImage) {
    return resolveDisplaySrc(element.fillImage.src, urlMap);
  }
  return undefined;
}

export function resolveDisplaySrc(
  src: string,
  urlMap: Record<string, string>,
): string {
  const ref = parseAssetSrc(src);
  if (!ref) {
    return src;
  }
  return urlMap[assetRefKey(ref)] ?? src;
}

function mapBackground(
  background: SlideBackground | undefined,
  urlMap: Record<string, string>,
): SlideBackground | undefined {
  if (!background?.image) {
    return background;
  }
  return {
    ...background,
    image: {
      ...background.image,
      src: resolveDisplaySrc(background.image.src, urlMap),
    },
  };
}

function mapElement(
  element: CanvasElement,
  urlMap: Record<string, string>,
): CanvasElement {
  if (element.type === 'image') {
    return {
      ...element,
      src: resolveDisplaySrc(element.src, urlMap),
    };
  }

  if (element.type === 'shape' && element.fillImage) {
    return {
      ...element,
      fillImage: {
        ...element.fillImage,
        src: resolveDisplaySrc(element.fillImage.src, urlMap),
      },
    };
  }

  return element;
}

/** Deep-clone document with asset: srcs replaced by public URLs (for export). */
export function resolveDocumentAssetUrls(
  document: CanvasDocument,
  urlMap: Record<string, string>,
): CanvasDocument {
  return {
    ...document,
    slides: document.slides.map((slide) => ({
      ...slide,
      background: mapBackground(slide.background, urlMap),
      elements: slide.elements.map((element) => mapElement(element, urlMap)),
    })),
  };
}

/**
 * Resolve user-assets refs to stable public object URLs.
 * Non-user-assets buckets are ignored.
 * Author: Mike
 */
export function createPublicUserAssetUrlMap(
  refs: AssetRef[],
): Record<string, string> {
  if (!supabase || refs.length === 0) {
    return {};
  }

  const bucket = supabase.storage.from(USER_ASSETS_BUCKET);
  return buildPublicUserAssetUrlMap(
    refs,
    (storagePath) => bucket.getPublicUrl(storagePath).data.publicUrl,
  );
}
