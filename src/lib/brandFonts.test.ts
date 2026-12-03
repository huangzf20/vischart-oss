import { describe, expect, it, vi } from 'vitest';
import {
  createDefaultCanvasDocument,
  createDefaultTextElement,
  normalizeCanvasDocument,
} from './canvasModel';
import {
  canvasAssetsFromBrandFonts,
  embedUploadedBrandFonts,
  googleFamiliesFromBrandFonts,
  loadBrandFonts,
  loadCanvasFontAssets,
  registerCanvasFontAssets,
  upsertCanvasFontAsset,
} from './brandFonts';
import { collectCanvasDocumentGoogleFontFaces } from './fonts';
import type { BrandFont } from './brandModel';

const uploadedFont: BrandFont = {
  id: 'font-upload',
  family: 'Acme Sans',
  value: '"Acme Sans", sans-serif',
  source: 'upload',
  faces: [
    {
      weight: 400,
      style: 'normal',
      bucket: 'brand-fonts',
      storagePath: 'user-1/brand-1/font-upload/400-normal.woff2',
      mediaType: 'font/woff2',
      byteSize: 1024,
    },
  ],
};

const googleFont: BrandFont = {
  id: 'font-google',
  family: 'Shrikhand',
  value: '"Shrikhand", "Segoe UI", Arial, sans-serif',
  source: 'google',
  faces: [],
};

describe('CanvasDocument fontAssets', () => {
  it('copies uploaded font faces into the document once per family', () => {
    const first = upsertCanvasFontAsset(createDefaultCanvasDocument(), uploadedFont);
    const second = upsertCanvasFontAsset(first, uploadedFont);
    expect(second.fontAssets).toEqual([
      {
        family: 'Acme Sans',
        faces: uploadedFont.faces.map(({ weight, style, bucket, storagePath }) => ({
          weight,
          style,
          bucket,
          storagePath,
        })),
      },
    ]);
  });

  it('removes malformed font manifests when normalizing persisted documents', () => {
    const canvasDocument = createDefaultCanvasDocument();
    const normalized = normalizeCanvasDocument({
      ...canvasDocument,
      fontAssets: [
        {
          family: 'Acme Sans',
          faces: [
            {
              weight: 400,
              style: 'normal',
              bucket: 'brand-fonts',
              storagePath: 'user-1/brand-1/font-1/400-normal.woff2',
            },
            {
              weight: -1,
              style: 'normal',
              bucket: 'brand-fonts',
              storagePath: '../escape.woff2',
            },
          ],
        },
        { family: '', faces: [] },
      ],
    });

    expect(normalized.fontAssets).toEqual([
      {
        family: 'Acme Sans',
        faces: [
          {
            weight: 400,
            style: 'normal',
            bucket: 'brand-fonts',
            storagePath: 'user-1/brand-1/font-1/400-normal.woff2',
          },
        ],
      },
    ]);
  });
});

describe('uploaded font loading', () => {
  it('registers each face once and excludes its family from Google preload', async () => {
    const canvasDocument = upsertCanvasFontAsset(createDefaultCanvasDocument(), uploadedFont);
    canvasDocument.slides[0]!.elements.push(
      createDefaultTextElement('text-1', { width: 200, height: 80 }),
    );
    const text = canvasDocument.slides[0]!.elements[0]!;
    if (text.type === 'text') {
      text.fontFamily = uploadedFont.value;
    }

    registerCanvasFontAssets(canvasDocument.fontAssets ?? []);
    expect(collectCanvasDocumentGoogleFontFaces(canvasDocument)).not.toContain('Acme Sans');

    const load = vi.fn().mockResolvedValue(undefined);
    const add = vi.fn();
    await loadCanvasFontAssets(canvasDocument.fontAssets ?? [], {
      publicUrl: (path) => `https://cdn.example/${path}`,
      createFace: (_family, _source, descriptors) => ({ load, descriptors }),
      addFace: add,
    });
    await loadCanvasFontAssets(canvasDocument.fontAssets ?? [], {
      publicUrl: (path) => `https://cdn.example/${path}`,
      createFace: (_family, _source, descriptors) => ({ load, descriptors }),
      addFace: add,
    });

    expect(load).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
  });
});

describe('brand fonts from the API', () => {
  it('turns uploaded brand fonts into canvas assets and ignores Google families', () => {
    expect(canvasAssetsFromBrandFonts([googleFont, uploadedFont])).toEqual([
      {
        family: 'Acme Sans',
        faces: uploadedFont.faces.map(({ weight, style, bucket, storagePath }) => ({
          weight,
          style,
          bucket,
          storagePath,
        })),
      },
    ]);
    expect(googleFamiliesFromBrandFonts([googleFont, uploadedFont])).toEqual(['Shrikhand']);
  });

  it('loads uploaded brand fonts even when they are not yet in the canvas document', async () => {
    const brandUpload: BrandFont = {
      ...uploadedFont,
      family: 'cn1',
      value: '"cn1", sans-serif',
      faces: uploadedFont.faces.map((face) => ({
        ...face,
        storagePath: 'user-1/brand-1/font-cn1/400-normal.ttf',
      })),
    };
    const canvasDocument = createDefaultCanvasDocument();
    canvasDocument.slides[0]!.elements.push(
      createDefaultTextElement('text-1', { width: 200, height: 80 }),
    );
    const text = canvasDocument.slides[0]!.elements[0]!;
    if (text.type === 'text') {
      text.fontFamily = brandUpload.value;
    }

    const load = vi.fn().mockResolvedValue(undefined);
    const add = vi.fn();
    await loadBrandFonts([googleFont, brandUpload], {
      publicUrl: (path) => `https://cdn.example/${path}`,
      createFace: (_family, _source, descriptors) => ({ load, descriptors }),
      addFace: add,
    });

    expect(load).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
    expect(collectCanvasDocumentGoogleFontFaces(canvasDocument)).not.toContain('cn1');
  });

  it('embeds an uploaded brand font into the document once its family is used', () => {
    const canvasDocument = createDefaultCanvasDocument();
    canvasDocument.slides[0]!.elements.push(
      createDefaultTextElement('text-1', { width: 200, height: 80 }),
    );
    const text = canvasDocument.slides[0]!.elements[0]!;
    if (text.type === 'text') {
      text.fontFamily = uploadedFont.value;
    }

    const unused = embedUploadedBrandFonts(createDefaultCanvasDocument(), [uploadedFont], []);
    expect(unused.fontAssets).toBeUndefined();

    const embedded = embedUploadedBrandFonts(
      canvasDocument,
      [googleFont, uploadedFont],
      ['Acme Sans'],
    );
    expect(embedded.fontAssets?.[0]?.family).toBe('Acme Sans');
    expect(embedUploadedBrandFonts(embedded, [uploadedFont], ['Acme Sans'])).toBe(embedded);
  });
});
