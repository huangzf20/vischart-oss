import { describe, expect, it } from 'vitest';
import type { CanvasDocument } from './canvasModel';
import { createDefaultShapeElement } from './canvasModel';
import {
  USER_ASSETS_BUCKET,
  collectAssetRefs,
  parseAssetSrc,
  resolveDisplaySrc,
  resolveDocumentAssetUrls,
  resolveElementDisplaySrc,
  toAssetSrc,
} from './userAssets';

describe('userAssets helpers', () => {
  it('round-trips asset src encoding', () => {
    const path = 'user-1/asset-abc.png';
    const src = toAssetSrc(USER_ASSETS_BUCKET, path);

    expect(src).toBe('asset:user-assets/user-1/asset-abc.png');
    expect(parseAssetSrc(src)).toEqual({
      bucket: 'user-assets',
      storagePath: path,
    });
    expect(parseAssetSrc('data:image/png;base64,aaa')).toBeNull();
    expect(parseAssetSrc('https://example.com/a.png')).toBeNull();
  });

  it('collects unique asset refs from backgrounds and image elements', () => {
    const document: CanvasDocument = {
      activeSlideId: 's1',
      selectedElementIds: [],
      slides: [
        {
          id: 's1',
          name: 'Page 1',
          background: {
            image: {
              src: toAssetSrc(USER_ASSETS_BUCKET, 'u1/bg.png'),
              fit: 'cover',
            },
          },
          elements: [
            {
              id: 'img-1',
              type: 'image',
              name: 'Hero',
              alt: 'Hero',
              x: 0,
              y: 0,
              width: 100,
              height: 100,
              rotation: 0,
              src: toAssetSrc(USER_ASSETS_BUCKET, 'u1/hero.png'),
              fit: 'contain',
            },
            {
              id: 'img-2',
              type: 'image',
              name: 'Dup',
              alt: 'Dup',
              x: 0,
              y: 0,
              width: 50,
              height: 50,
              rotation: 0,
              src: toAssetSrc(USER_ASSETS_BUCKET, 'u1/bg.png'),
              fit: 'cover',
            },
            {
              id: 'text-1',
              type: 'text',
              name: 'Title',
              x: 0,
              y: 0,
              width: 100,
              height: 40,
              rotation: 0,
              content: 'Hello',
              fontFamily: 'Arial',
              fontSize: 24,
              fontWeight: 700,
              color: '#000',
              align: 'left',
            },
          ],
        },
      ],
    };

    expect(collectAssetRefs(document)).toEqual([
      { bucket: 'user-assets', storagePath: 'u1/bg.png' },
      { bucket: 'user-assets', storagePath: 'u1/hero.png' },
    ]);
  });

  it('resolves display and document URLs from a signed map', () => {
    const assetSrc = toAssetSrc(USER_ASSETS_BUCKET, 'u1/bg.png');
    const signed = 'https://example.com/signed/bg.png';
    const urlMap = { 'user-assets/u1/bg.png': signed };

    expect(resolveDisplaySrc(assetSrc, urlMap)).toBe(signed);
    expect(resolveDisplaySrc('https://cdn.example/a.png', urlMap)).toBe(
      'https://cdn.example/a.png',
    );

    const document: CanvasDocument = {
      activeSlideId: 's1',
      selectedElementIds: [],
      slides: [
        {
          id: 's1',
          name: 'Page 1',
          background: { image: { src: assetSrc, fit: 'cover' } },
          elements: [],
        },
      ],
    };

    const resolved = resolveDocumentAssetUrls(document, urlMap);
    expect(resolved.slides[0]?.background).toEqual({
      image: { src: signed, fit: 'cover' },
    });
    expect(document.slides[0]?.background).toEqual({
      image: { src: assetSrc, fit: 'cover' },
    });
  });

  it('collects and resolves shape fill images', () => {
    const assetSrc = toAssetSrc(USER_ASSETS_BUCKET, 'u1/fill.png');
    const signed = 'https://example.com/signed/fill.png';
    const document: CanvasDocument = {
      activeSlideId: 's1',
      selectedElementIds: [],
      slides: [
        {
          id: 's1',
          name: 'Page 1',
          elements: [
            {
              ...createDefaultShapeElement('shape-1', 'rect'),
              fillImage: { src: assetSrc, fit: 'cover' },
            },
          ],
        },
      ],
    };

    expect(collectAssetRefs(document)).toEqual([
      { bucket: 'user-assets', storagePath: 'u1/fill.png' },
    ]);

    const resolved = resolveDocumentAssetUrls(document, {
      'user-assets/u1/fill.png': signed,
    });
    const shape = resolved.slides[0]?.elements[0];
    expect(shape?.type === 'shape' && shape.fillImage).toEqual({
      src: signed,
      fit: 'cover',
    });
  });

  it('resolves the paintable src per element type', () => {
    const assetSrc = toAssetSrc(USER_ASSETS_BUCKET, 'u1/fill.png');
    const urlMap = { 'user-assets/u1/fill.png': 'https://example.com/signed/fill.png' };
    const shape = createDefaultShapeElement('shape-1', 'rect');

    expect(resolveElementDisplaySrc(shape, urlMap)).toBeUndefined();
    expect(
      resolveElementDisplaySrc({ ...shape, fillImage: { src: assetSrc } }, urlMap),
    ).toBe('https://example.com/signed/fill.png');
  });
});
