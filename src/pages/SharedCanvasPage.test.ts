import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sourceUrl = new URL('./SharedCanvasPage.tsx', import.meta.url);
const source = existsSync(sourceUrl) ? readFileSync(sourceUrl, 'utf8') : '';
const css = existsSync(new URL('./SharedCanvasPage.module.css', import.meta.url))
  ? readFileSync(new URL('./SharedCanvasPage.module.css', import.meta.url), 'utf8')
  : '';

describe('SharedCanvasPage font loading', () => {
  it('loads the document fonts and waits before painting the artboard', () => {
    expect(source).toContain('useCanvasFonts(');
    expect(source).toMatch(/fontsReady\s*=\s*useCanvasFonts/);
    expect(source).toMatch(/loading\s*\|\|\s*!fontsReady|!fontsReady\s*\|\|\s*loading/);
  });
});

describe('SharedCanvasPage viewport', () => {
  it('re-fits after fonts are ready and exposes zoom controls', () => {
    expect(source).toMatch(/computeFitZoom[\s\S]*fontsReady/);
    expect(source).toContain('aria-label="Zoom out"');
    expect(source).toContain('aria-label="Zoom in"');
    expect(source).toContain('shareDisplayZoom');
    expect(source).toContain('styles.zoomControls');
    expect(css).toMatch(/\.zoomControls\s*\{[^}]*position:\s*fixed/);
    expect(css).toMatch(/\.pager\s*\{[^}]*position:\s*fixed/);
    expect(css).not.toMatch(/padding:\s*12px 12px 72px/);
  });

  it('shows pager and zoom chrome on pointer activity, then hides them when idle', () => {
    expect(source).toContain('SHARE_CHROME_IDLE_MS');
    expect(source).toContain('onPointerMove');
    expect(source).toContain('onPointerDown');
    expect(source).toContain('styles.chromeHidden');
    expect(css).toMatch(/\.chromeHidden\s*\{[^}]*opacity:\s*0/);
  });
});
