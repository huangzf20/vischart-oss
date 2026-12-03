import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Author: Mike */

const here = dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(join(here, file), 'utf8');

const view = read('CanvasElementView.tsx');
const css = read('CanvasElementView.module.css');
const picker = read('ChartPatternPicker.tsx');
const exportSource = readFileSync(join(here, '../../lib/canvasExport.ts'), 'utf8');

describe('shape pattern on canvas', () => {
  it('paints every closed shape family', () => {
    // Circles and path shapes fill a second copy of their own geometry; the rect
    // branch is a div, so it gets an overlay svg clipped by the rounded box.
    expect(view).toContain('fill={`url(#${fillImageSrc ? patternId : texturePatternId})`}');
    expect(view).toMatch(/styles\.shapeFillTexture[\s\S]*?url\(#\$\{texturePatternId\}\)/);
    expect(css).toMatch(/\.shapeFillTexture\s*\{[^}]*border-radius:\s*inherit/s);
  });

  it('reads size and ink from the resolved paint', () => {
    expect(view).toMatch(
      /<PatternTileDef[\s\S]*?ink=\{pattern\.ink\}[\s\S]*?scale=\{pattern\.scale\}/,
    );
  });
});

describe('one tile geometry behind preview, canvas and export', () => {
  it('has the picker and the canvas share the same paint server', () => {
    expect(picker).toContain('<PatternTileDef');
    expect(view).toContain('<PatternTileDef');
    expect(picker).not.toContain('patternUnits');
  });

  it('rasterizes the same tile for exports', () => {
    expect(exportSource).toContain('drawPatternTile(tileContext, tile, paint.ink)');
    // A 1x tile stretched to a 3x download looks soft, so the tile follows the CTM.
    expect(exportSource).toContain('context.getTransform?.().a');
  });
});
