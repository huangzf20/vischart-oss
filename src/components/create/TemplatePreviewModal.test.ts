import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sourceUrl = new URL('./TemplatePreviewModal.tsx', import.meta.url);
const source = existsSync(sourceUrl) ? readFileSync(sourceUrl, 'utf8') : '';

describe('TemplatePreviewModal font loading', () => {
  it('loads the document fonts and waits before painting the preview', () => {
    expect(source).toContain('useCanvasFonts(');
    expect(source).toMatch(/fontsReady\s*=\s*useCanvasFonts/);
    expect(source).toMatch(/loading\s*\|\|\s*!fontsReady|!fontsReady\s*\|\|\s*loading/);
  });
});
