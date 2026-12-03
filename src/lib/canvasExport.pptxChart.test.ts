import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Author: Mike */

const source = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'canvasExport.ts'),
  'utf8',
);

function pptxBranch(marker: string): string {
  const start = source.indexOf(marker);
  expect(start, `missing PPTX branch: ${marker}`).toBeGreaterThan(-1);
  return source.slice(start, start + 600);
}

describe('PPTX export parity with PNG', () => {
  it('rasterizes charts through drawChartElement so box chrome survives', () => {
    expect(source).toContain('async function resolveChartData');
    expect(source).toContain('await drawChartElement(context, { ...element, x: 0, y: 0, rotation: 0 }');
  });

  it('places the chart at the element frame, not the padded inner content box', () => {
    const branch = pptxBranch("data: await resolveChartData(element)");
    expect(branch).toContain('pxToSlideX(element.x');
    expect(branch).toContain('pxToSlideW(element.width');
    expect(branch).not.toContain('getChartContentOrigin');
  });

  it('carries rotation onto charts and images like it already does for shapes', () => {
    expect(pptxBranch('data: await resolveChartData(element)')).toContain(
      'rotate: element.rotation',
    );
    expect(pptxBranch('data: imageData')).toContain('rotate: element.rotation');
  });
});
