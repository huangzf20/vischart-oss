import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Author: Mike */

const source = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'canvasExport.ts'),
  'utf8',
);

function shapeBranch(kind: 'rect' | 'circle' | 'path'): string {
  const patterns = {
    rect: /if \(element\.shapeKind === 'rect'\)[\s\S]*?(?=if \(element\.shapeKind === 'circle')/,
    circle: /if \(element\.shapeKind === 'circle'\)[\s\S]*?(?=if \(isPathShape)/,
    path: /if \(isPathShape\(element\.shapeKind\)\)[\s\S]*?(?=if \(!isLineLikeShape)/,
  };
  const branch = source.match(patterns[kind])?.[0];
  expect(branch).toBeTruthy();
  return branch!;
}

describe('shape export awaits its fill image', () => {
  it('loads the fill image before painting', () => {
    expect(source).toMatch(
      /async function drawShapeElement[\s\S]*?await loadImageElement\(element\.fillImage\.src\)/,
    );
  });

  it('keeps the pptx raster path awaited', () => {
    expect(source).toContain('async function resolveShapeData');
    expect(source).toContain('await drawShapeElement(context, {');
    expect(source).toContain('data: await resolveShapeData(element)');
  });

  it('awaits shapes while rendering a slide', () => {
    expect(source).toContain('await drawShapeElement(context, element)');
  });
});

describe('shape export paint order', () => {
  it.each(['rect', 'circle', 'path'] as const)(
    'clips the image between fill and stroke (%s)',
    (kind) => {
      const branch = shapeBranch(kind);
      const fillIndex = branch.indexOf('shouldFill');
      const clipIndex = branch.indexOf('context.clip(');
      const imageIndex = branch.indexOf('drawShapeFillImage(');
      const strokeIndex = branch.indexOf('shouldStroke');
      const textIndex = branch.indexOf('drawShapeTextElement(');

      expect(fillIndex).toBeGreaterThanOrEqual(0);
      expect(clipIndex).toBeGreaterThan(fillIndex);
      expect(imageIndex).toBeGreaterThan(clipIndex);
      expect(strokeIndex).toBeGreaterThan(imageIndex);
      expect(textIndex).toBeGreaterThan(strokeIndex);
    },
  );

  it('draws circles from the shorter side, like the live canvas does', () => {
    expect(shapeBranch('circle')).toMatch(
      /Math\.min\(element\.width, element\.height\) \/ 2 - strokeWidth \/ 2/,
    );
  });
});

describe('shape fill pattern export', () => {
  it.each(['rect', 'circle', 'path'] as const)(
    'paints the texture over the fill, under the stroke (%s)',
    (kind) => {
      const branch = shapeBranch(kind);
      const fillIndex = branch.indexOf('shouldFill');
      const textureIndex = branch.indexOf('shapeFillPatternPaint(');
      const strokeIndex = branch.indexOf('shouldStroke');

      expect(textureIndex).toBeGreaterThan(fillIndex);
      expect(strokeIndex).toBeGreaterThan(textureIndex);
    },
  );

  it('anchors the tile at the frame, like the canvas pattern does', () => {
    expect(source).toMatch(/setTransform\(\s*new DOMMatrix\(\)\s*\.translate\(origin\.x, origin\.y\)/);
    // Path shapes translate to the frame before filling, so their origin is 0,0.
    expect(shapeBranch('path')).toContain(
      'shapeFillPatternPaint(context, element, { x: 0, y: 0 })',
    );
    expect(shapeBranch('rect')).toMatch(/shapeFillPatternPaint\(context, element, \{\s*x: element\.x/);
  });
});

describe('shape fill image transform', () => {
  it('reuses the background pan / zoom geometry', () => {
    expect(source).toMatch(
      /function drawShapeFillImage[\s\S]*?computeBackgroundDrawRect\([\s\S]*?element\.fillImage,/,
    );
  });

  it('offsets the draw rect by the frame origin the context is already at', () => {
    expect(source).toMatch(
      /function drawShapeFillImage[\s\S]*?context\.drawImage\(image, origin\.x \+ rect\.x, origin\.y \+ rect\.y, rect\.width, rect\.height\)/,
    );
    // Path shapes translate to the frame before clipping, so their origin must be 0,0.
    expect(shapeBranch('path')).toContain(
      'drawShapeFillImage(context, fillImage, element, { x: 0, y: 0 })',
    );
    expect(shapeBranch('rect')).toContain(
      'drawShapeFillImage(context, fillImage, element, { x: element.x, y: element.y })',
    );
  });
});

describe('shape shadow export', () => {
  it.each(['rect', 'circle', 'path'] as const)(
    'casts the silhouette before the clean fill (%s)',
    (kind) => {
      const branch = shapeBranch(kind);
      const shadowIndex = branch.indexOf('paintCanvasBoxShadow(');
      const fillIndex = branch.lastIndexOf('if (shouldFill)');
      const strokeIndex = branch.indexOf('shouldStroke');

      expect(shadowIndex).toBeGreaterThanOrEqual(0);
      expect(fillIndex).toBeGreaterThan(shadowIndex);
      expect(strokeIndex).toBeGreaterThan(fillIndex);
    },
  );

  it('uses the shared canvas shadow helper', () => {
    expect(source).toMatch(
      /function paintCanvasBoxShadow[\s\S]*?CHART_BOX_SHADOW_CANVAS\[preset\]/,
    );
  });
});

describe('shape text export reuses the text pipeline', () => {
  it('draws through drawTextElement with the synthetic element', () => {
    expect(source).toMatch(
      /function drawShapeTextElement[\s\S]*?shapeTextAsTextElement\(element\)[\s\S]*?drawTextElement\(context, \{ \.\.\.synthetic, y: synthetic\.y \+ offset \}\)/,
    );
  });

  it('measures the wrapped height with the same font it draws with', () => {
    expect(source).toMatch(
      /function drawShapeTextElement[\s\S]*?context\.font = buildCanvasContextFont\(synthetic\)[\s\S]*?measureShapeTextHeight\(/,
    );
  });

  it('preloads fonts for shape text as well as text elements', () => {
    expect(source).toContain('collectCanvasFontRequests(elements)');
    expect(source).toContain('collectCanvasFontRequests(slide.elements)');
  });
});
