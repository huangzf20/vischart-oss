import type { CanvasDocument, CanvasFontAsset } from './canvasModel';
import type { BrandFont } from './brandModel';
import { supabase } from './supabase';

type FontFaceLoader = {
  load: () => Promise<unknown>;
};

export type CanvasFontLoadOptions = {
  publicUrl: (storagePath: string) => string;
  createFace: (
    family: string,
    source: string,
    descriptors: FontFaceDescriptors,
  ) => FontFaceLoader;
  addFace: (face: unknown) => void;
};

const uploadedFamilies = new Set<string>();
const loadingFaces = new Map<string, Promise<void>>();

function defaultPublicUrl(storagePath: string): string {
  if (!supabase) {
    return '';
  }
  return supabase.storage.from('brand-fonts').getPublicUrl(storagePath).data.publicUrl;
}

function defaultCreateFace(
  family: string,
  source: string,
  descriptors: FontFaceDescriptors,
): FontFace {
  return new FontFace(family, source, descriptors);
}

function defaultAddFace(face: unknown): void {
  if (typeof globalThis.document === 'undefined' || !(face instanceof FontFace)) {
    return;
  }
  globalThis.document.fonts.add(face);
}

function defaultOptions(): CanvasFontLoadOptions {
  return {
    publicUrl: defaultPublicUrl,
    createFace: defaultCreateFace,
    addFace: defaultAddFace,
  };
}

export function registerCanvasFontAssets(fontAssets: CanvasFontAsset[]): void {
  for (const asset of fontAssets) {
    if (asset.family.trim()) {
      uploadedFamilies.add(asset.family.trim().toLowerCase());
    }
  }
}

export function isBrandUploadedFont(family: string): boolean {
  return uploadedFamilies.has(family.trim().toLowerCase());
}

export async function loadCanvasFontAssets(
  fontAssets: CanvasFontAsset[],
  options: CanvasFontLoadOptions = defaultOptions(),
): Promise<void> {
  registerCanvasFontAssets(fontAssets);

  await Promise.all(
    fontAssets.flatMap((asset) =>
      asset.faces.map(async (face) => {
        const key = [
          asset.family.toLowerCase(),
          face.weight,
          face.style,
          face.bucket,
          face.storagePath,
        ].join(':');
        const existing = loadingFaces.get(key);
        if (existing) {
          return existing;
        }

        const pending = (async () => {
          const url = options.publicUrl(face.storagePath);
          if (!url) {
            return;
          }
          const fontFace = options.createFace(asset.family, `url("${url}")`, {
            weight: String(face.weight),
            style: face.style,
          });
          const loaded = await fontFace.load();
          options.addFace(loaded);
        })().catch(() => undefined);
        loadingFaces.set(key, pending);
        return pending;
      }),
    ),
  );
}

export function upsertCanvasFontAsset(
  canvasDocument: CanvasDocument,
  font: BrandFont,
): CanvasDocument {
  if (font.source !== 'upload' || font.faces.length === 0) {
    return canvasDocument;
  }

  const asset: CanvasFontAsset = {
    family: font.family,
    faces: font.faces.map(({ weight, style, bucket, storagePath }) => ({
      weight,
      style,
      bucket,
      storagePath,
    })),
  };
  const existing = canvasDocument.fontAssets ?? [];
  return {
    ...canvasDocument,
    fontAssets: [...existing.filter((item) => item.family !== font.family), asset],
  };
}

export function canvasAssetsFromBrandFonts(fonts: BrandFont[]): CanvasFontAsset[] {
  const assets: CanvasFontAsset[] = [];
  for (const font of fonts) {
    if (font.source !== 'upload' || font.faces.length === 0 || !font.family.trim()) {
      continue;
    }
    assets.push({
      family: font.family,
      faces: font.faces.map(({ weight, style, bucket, storagePath }) => ({
        weight,
        style,
        bucket,
        storagePath,
      })),
    });
  }
  return assets;
}

export function googleFamiliesFromBrandFonts(fonts: BrandFont[]): string[] {
  return fonts
    .filter((font) => font.source === 'google' && font.family.trim())
    .map((font) => font.family.trim());
}

export async function loadBrandFonts(
  fonts: BrandFont[],
  options: CanvasFontLoadOptions = defaultOptions(),
): Promise<void> {
  await loadCanvasFontAssets(canvasAssetsFromBrandFonts(fonts), options);
}

export function embedUploadedBrandFonts(
  canvasDocument: CanvasDocument,
  fonts: BrandFont[],
  usedFamilies: Iterable<string>,
): CanvasDocument {
  const used = new Set(
    [...usedFamilies].map((family) => family.trim().toLowerCase()).filter(Boolean),
  );
  let next = canvasDocument;
  for (const font of fonts) {
    if (font.source !== 'upload' || font.faces.length === 0) {
      continue;
    }
    if (!used.has(font.family.trim().toLowerCase())) {
      continue;
    }
    const already = next.fontAssets?.some(
      (asset) => asset.family.trim().toLowerCase() === font.family.trim().toLowerCase(),
    );
    if (already) {
      continue;
    }
    next = upsertCanvasFontAsset(next, font);
  }
  return next;
}
