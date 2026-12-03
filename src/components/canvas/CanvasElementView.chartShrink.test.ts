import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Regression: after enlarging a chart then shrinking it, ECharts/zrender keeps an
 * inner div with fixed px size. Grid/flex `min-width: auto` then refuses to shrink
 * the preview host, so ResizeObserver never fires and the chart stays large.
 */
describe('chart element shrink CSS', () => {
  const css = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'CanvasElementView.module.css'),
    'utf8',
  );

  it('lets .echart-preview shrink below zrender content size', () => {
    expect(css).toMatch(
      /\.object\s+:global\(\.echart-preview\)\s*\{[^}]*min-width:\s*0/s,
    );
    expect(css).toMatch(
      /\.object\s+:global\(\.echart-preview\)\s*\{[^}]*min-height:\s*0/s,
    );
  });

  it('clips chart overflow while the instance catches up on resize', () => {
    expect(css).toMatch(/\.object\.chart\s*\{[^}]*overflow:\s*hidden/s);
  });
});
