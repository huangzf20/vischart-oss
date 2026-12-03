import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('UnsplashAssetSearch sticky chrome', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const css = readFileSync(join(dir, 'UnsplashAssetSearch.module.css'), 'utf8');
  const source = readFileSync(join(dir, 'UnsplashAssetSearch.tsx'), 'utf8');

  it('keeps tabs and search sticky together while the list scrolls', () => {
    expect(source).toMatch(/stickyChrome/);
    expect(source).toMatch(
      /stickyChrome[\s\S]*?tabs[\s\S]*?searchInput|stickyChrome[\s\S]*?Search assets/,
    );
    expect(css).toMatch(
      /\.root:not\(\.rootWide\)\s*\.stickyChrome\s*\{[^}]*position:\s*sticky/s,
    );
    expect(css).toMatch(
      /\.root:not\(\.rootWide\)\s*\.stickyChrome\s*\{[^}]*top:\s*-?14px/s,
    );
  });
});
