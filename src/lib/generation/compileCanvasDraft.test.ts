import { describe, expect, it } from 'vitest';
import { compileCanvasDraft } from './compileCanvasDraft';
import { toDraftAssetSrc } from './canvasDraftSchema';
import { CANVAS_ASSET_PLACEHOLDER_SRC } from './resolveCanvasAssets';
import { createDefaultTextElement } from '../canvasModel';

describe('compileCanvasDraft', () => {
  it('bakes resolved asset urls into image elements', () => {
    const resolved = new Map([['hero-photo', 'asset:user-assets/u/hero.png']]);
    const result = compileCanvasDraft({
      artboard: { width: 800, height: 1000 },
      pageIndex: 0,
      pageName: 'Cover',
      resolvedAssets: resolved,
      draft: {
        background: { fill: { kind: 'color', value: '#fff' } },
        elements: [
          {
            ...createDefaultTextElement('title', {
              x: 40,
              y: 40,
              width: 400,
              height: 60,
              rotation: 0,
            }),
            content: 'Hello',
            fontSize: 40,
            fontWeight: 700,
            color: '#111',
            align: 'left',
          },
          {
            id: 'hero',
            type: 'image',
            x: 40,
            y: 120,
            width: 400,
            height: 300,
            src: toDraftAssetSrc('hero-photo'),
            fit: 'cover',
          },
        ],
        assets: [
          {
            id: 'hero-photo',
            kind: 'photo',
            prompt: 'photo',
            target: { kind: 'element', elementId: 'hero' },
          },
        ],
      },
    });

    expect(result.slide.name).toBe('Cover');
    const image = result.slide.elements.find((el) => el.type === 'image');
    expect(image).toMatchObject({ src: 'asset:user-assets/u/hero.png' });
  });

  it('uses placeholder when an asset is missing from the map', () => {
    const result = compileCanvasDraft({
      artboard: { width: 800, height: 1000 },
      pageIndex: 0,
      resolvedAssets: new Map(),
      draft: {
        elements: [
          {
            id: 'hero',
            type: 'image',
            x: 40,
            y: 120,
            width: 400,
            height: 300,
            src: toDraftAssetSrc('missing'),
            fit: 'cover',
          },
        ],
        assets: [
          {
            id: 'missing',
            kind: 'photo',
            prompt: 'photo',
            target: { kind: 'element', elementId: 'hero' },
          },
        ],
      },
    });

    const image = result.slide.elements.find((el) => el.type === 'image');
    expect(image).toMatchObject({ src: CANVAS_ASSET_PLACEHOLDER_SRC });
    expect(result.warnings.some((w) => /placeholder/i.test(w))).toBe(true);
  });
});
