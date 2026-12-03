import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('UnsplashAssetSearch masonry layout', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const css = readFileSync(join(dir, 'UnsplashAssetSearch.module.css'), 'utf8');
  const source = readFileSync(join(dir, 'UnsplashAssetSearch.tsx'), 'utf8');

  it('uses column-bucket waterfall layout instead of row-aligned grid cells', () => {
    expect(source).toMatch(/splitIntoMasonryColumns/);
    expect(source).toMatch(/masonryColumn/);
    expect(css).toMatch(/\.masonryColumn\s*\{[^}]*flex-direction:\s*column/s);
  });
});
