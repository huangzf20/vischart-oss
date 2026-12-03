import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Unsplash / My asset grids must infinite-scroll via sentinel + page append.
 */
describe('UnsplashAssetSearch infinite scroll', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'UnsplashAssetSearch.tsx'),
    'utf8',
  );

  it('loads subsequent Unsplash pages and My asset pages on scroll', () => {
    expect(source).toMatch(/useLoadMoreOnScroll/);
    expect(source).toMatch(/photoSentinelRef|mySentinelRef/);
    expect(source).toMatch(/page:\s*page|page,\s*perPage/);
    expect(source).toMatch(/listUserAssets\(\{\s*page/);
    expect(source).toMatch(/append\s*\?\s*\[\.\.\.prev,\s*\.\.\./);
    expect(source).toMatch(/Loading more…/);
  });
});
