import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('UserAssetGrid photo-matching style', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const css = readFileSync(join(dir, 'UserAssetGrid.module.css'), 'utf8');
  const source = readFileSync(join(dir, 'UserAssetGrid.tsx'), 'utf8');

  it('matches Unsplash waterfall cards (natural height, column buckets)', () => {
    expect(source).toMatch(/splitIntoMasonryColumns/);
    expect(css).toMatch(/\.preview\s*\{[^}]*height:\s*auto/s);
    expect(css).not.toMatch(/\.preview\s*\{[^}]*aspect-ratio/s);
    expect(css).toMatch(/\.cardMain\s*\{[^}]*border:\s*0/s);
    expect(css).toMatch(/\.column\s*\{[^}]*flex-direction:\s*column/s);
    expect(source).not.toMatch(/title=\{assetLabel/);
    expect(source).not.toMatch(/styles\.label/);
    expect(css).not.toMatch(/\.label\s*\{/);
  });

  it('places download and delete controls at the bottom-left of each image card', () => {
    expect(source).toMatch(/aria-label="Download image"/);
    expect(source).toMatch(/aria-label="Delete image"/);
    expect(source).toMatch(/downloadUrl/);
    expect(source).toMatch(/softDeleteUserAsset|onDeleted/);
    expect(css).toMatch(/\.cardToolbar\s*\{[^}]*bottom:\s*6px/s);
    expect(css).toMatch(/\.cardToolbar\s*\{[^}]*left:\s*6px/s);
    expect(css).toMatch(/\.cardActions\s*\{[^}]*top:\s*6px/s);
  });

  it('confirms image delete with ConfirmDialog instead of window.confirm', () => {
    expect(source).toContain('<ConfirmDialog');
    expect(source).toContain('Delete this image?');
    expect(source).not.toMatch(/window\.confirm|globalThis\.confirm/);
  });
});

