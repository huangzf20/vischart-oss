import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Author: Mike */

const source = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'CanvasElementView.tsx'),
  'utf8',
);
const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'CanvasElementView.module.css'),
  'utf8',
);

describe('shape fill image pan / zoom on canvas', () => {
  it('measures the source image and builds the draw rect from the fill transform', () => {
    expect(source).toContain('useImageNaturalSize(shapeFillImageSrc)');
    expect(source).toMatch(
      /computeBackgroundDrawRect\(\s*\{ width: element\.width, height: element\.height \},\s*shapeFillImageSize,\s*element\.fillImage,/,
    );
  });

  it('pans SVG fill images through a pattern so the painted shape never moves', () => {
    expect(source).toMatch(/<pattern[\s\S]*?patternUnits="userSpaceOnUse"[\s\S]*?<image/);
    // The shape itself carries the paint, so no separate clip is needed for the image.
    expect(source).not.toContain('fill-clip');
    expect(source).toContain('fill={`url(#${fillImageSrc ? patternId : texturePatternId})`}');
  });

  it('pans rectangle fills without moving the layer itself', () => {
    // A layer that changes geometry inside the scaled artboard leaves stale pixels behind
    // the image until the next full repaint, so the box stays full-bleed and only the
    // background paint moves.
    expect(css).toMatch(/\.shapeFillImage\s*\{[^}]*inset:\s*0/s);
    expect(source).toMatch(
      /backgroundPosition: `\$\{fillImageRect\.x\}px \$\{fillImageRect\.y\}px`/,
    );
    expect(source).toMatch(/backgroundSize: `\$\{Math\.max\(0, fillImageRect\.width\)\}px /);
    expect(source).not.toMatch(/styles\.shapeFillImage[\s\S]{0,400}left: fillImageRect\.x/);
  });
});
