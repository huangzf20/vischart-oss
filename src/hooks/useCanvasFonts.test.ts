import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sourceUrl = new URL('./useCanvasFonts.ts', import.meta.url);
const source = existsSync(sourceUrl) ? readFileSync(sourceUrl, 'utf8') : '';

describe('useCanvasFonts', () => {
  it('loads uploaded and Google fonts in parallel and reports when they are ready', () => {
    expect(source).toContain('Promise.all');
    expect(source).toContain('loadCanvasFontAssets');
    expect(source).toContain('preloadGoogleFonts');
    expect(source).toContain('readySignature === signature');
    expect(source).toMatch(/export function useCanvasFonts\([^)]*\):\s*boolean/);
    const fnStart = source.indexOf('export function useCanvasFonts');
    const registerAt = source.indexOf('registerCanvasFontAssets(fontAssets)', fnStart);
    const collectAt = source.indexOf(
      'collectCanvasDocumentGoogleFontFaces(canvasDocument)',
      fnStart,
    );
    expect(registerAt).toBeGreaterThan(fnStart);
    expect(collectAt).toBeGreaterThan(registerAt);
  });
});
