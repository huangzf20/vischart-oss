import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Author: Mike */

const source = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'canvasExport.ts'),
  'utf8',
);

const loader = source.match(
  /async function loadImageElementBitmap\([\s\S]*?\n}\n/,
)?.[0];

describe('image export honours canvas-only color edits', () => {
  it('routes every image bitmap through one recolor-aware loader', () => {
    expect(source).toMatch(
      /async function drawImageElement[\s\S]*?await loadImageElementBitmap\(element\)/,
    );
    expect(source).toMatch(
      /async function resolveImageData[\s\S]*?await loadImageElementBitmap\(element\)/,
    );
    // The old per-call-site branching is gone, so the two paths cannot drift.
    expect(source).not.toContain('isIconifyIconSrc');
  });

  it('recolors SVG artwork and keeps icons on the icon pipeline', () => {
    expect(loader).toBeTruthy();
    expect(loader).toMatch(/isCanvasIconSrc\(element\.src\)[\s\S]*?loadCanvasIconElement\(element\)/);
    expect(loader).toMatch(
      /isSvgImageSrc\(element\.src\) && hasSvgColorOverrides\(element\.colorMap\)/,
    );
    expect(loader).toMatch(/fetchRecoloredSvgSrc\(element\.src, element\.colorMap\)/);
    // Unreadable or unedited artwork still paints from its own URL.
    expect(loader).toMatch(/return loadImageElement\(element\.src\);/);
  });
});
