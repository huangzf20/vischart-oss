import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Rendering + uploading the project preview costs a rasterize, a JPEG upload and
 * a projects row update, so it must happen when leaving or saving by hand — not
 * on every 3s autosave.
 */
describe('project preview upload timing', () => {
  const pagesDir = dirname(fileURLToPath(import.meta.url));
  const canvasSource = readFileSync(join(pagesDir, 'CanvasPage.tsx'), 'utf8');

  it('uploads the preview only through the opt-in flushSave path', () => {
    const previewCalls =
      canvasSource.match(/scheduleProjectPreviewUpload\(/g) ?? [];
    expect(previewCalls).toHaveLength(1);
    expect(canvasSource).toMatch(
      /if\s*\(\s*options\?\.updatePreview\s*&&\s*isSupabaseConfigured\s*\)\s*\{\s*scheduleProjectPreviewUpload\(/,
    );
  });

  it('lets the autosave timer save without touching the preview', () => {
    expect(canvasSource).toMatch(
      /autosaveTimerRef\.current\s*=\s*window\.setTimeout\(\s*\(\)\s*=>\s*\{\s*void flushSave\(\);/,
    );
  });

  it('requests a preview when leaving the canvas or saving by hand', () => {
    expect(canvasSource).toMatch(
      /leaveFlushRef\.current\s*=\s*\(\)\s*=>\s*flushSaveRef\.current\(\{\s*updatePreview:\s*true\s*\}\)/,
    );
    expect(canvasSource).toMatch(
      /await flushSaveRef\.current\(\{\s*updatePreview:\s*true\s*\}\);\s*onBack\(\)/,
    );
    expect(canvasSource).toMatch(
      /isCanvasSaveHotkey\(event\)[\s\S]{0,120}flushSaveRef\.current\(\{\s*updatePreview:\s*true\s*\}\)/,
    );
  });

  it('still requests a preview when leaving an already-saved document', () => {
    // Autosave may have cleaned the document already; leaving must not skip the
    // preview that autosave deliberately did not upload.
    expect(canvasSource).toMatch(
      /dirtyRevisionRef\.current === savedRevisionRef\.current\s*\)\s*\{\s*setSaveStatus\('saved'\);\s*uploadPreviewIfRequested\(\);/,
    );
  });
});
