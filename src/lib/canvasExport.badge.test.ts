import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Author: Mike */

const source = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'canvasExport.ts'),
  'utf8',
);

describe('Made with Vischart badge on exports', () => {
  it('defines a drawMadeWithBadge function', () => {
    expect(source).toMatch(/function drawMadeWithBadge\(/);
  });

  it('draws badge with semi-transparent backdrop', () => {
    const badge = source.match(
      /function drawMadeWithBadge[\s\S]*?(?=function canvasToBlob)/
    )?.[0];
    expect(badge).toBeTruthy();
    expect(badge).toContain('Made with vischart.com');
    expect(badge).toMatch(/rgba\(255, 255, 255, 0\.\d+\)/); // White backdrop
    expect(badge).toContain('roundRect'); // Rounded corners
  });

  it('applies badge to PNG/JPEG exports', () => {
    expect(source).toMatch(
      /if \(request\.format === 'png' \|\| request\.format === 'jpeg'\)/
    );
    expect(source).toMatch(
      /drawMadeWithBadge\(ctx, canvas\.width, canvas\.height\)/
    );
  });

  it('skips badge on PPTX exports by returning early', () => {
    // PPTX branch returns before any badge drawing
    expect(source).toMatch(
      /if \(request\.format === 'pptx'\) \{[\s\S]*?await exportToPptx[\s\S]*?return;/
    );
  });

  it('applies badge to single element exports', () => {
    const elementExport = source.match(
      /export async function exportCanvasElementAsImage[\s\S]*?(?=export |$)/
    )?.[0];
    expect(elementExport).toBeTruthy();
    expect(elementExport).toContain('drawMadeWithBadge');
  });

  it('positions badge in bottom-right corner', () => {
    const badge = source.match(
      /function drawMadeWithBadge[\s\S]*?(?=function canvasToBlob)/
    )?.[0];
    expect(badge).toBeTruthy();
    expect(badge).toMatch(/canvasWidth - badgeWidth - margin/);
    expect(badge).toMatch(/canvasHeight - badgeHeight - margin/);
  });
});
