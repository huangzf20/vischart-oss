import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Browser Back must await the same flushSave as the top-left back button
 * BEFORE App applies the new pathname — otherwise CanvasPage unmounts mid-save.
 * Destination still comes from history (App setPathname only).
 */
describe('browser back auto-save (await before route change)', () => {
  const pagesDir = dirname(fileURLToPath(import.meta.url));
  const canvasSource = readFileSync(join(pagesDir, 'CanvasPage.tsx'), 'utf8');
  const appSource = readFileSync(join(pagesDir, '../App.tsx'), 'utf8');

  it('CanvasPage registers flushSave on leaveFlushRef instead of handling popstate itself', () => {
    expect(canvasSource).toMatch(/leaveFlushRef\?:/);
    expect(canvasSource).toMatch(
      /leaveFlushRef\.current\s*=\s*\(\)\s*=>\s*flushSaveRef\.current\(/,
    );
    expect(canvasSource).not.toMatch(
      /addEventListener\(\s*['"]popstate['"]\s*,\s*handlePopState\s*\)/,
    );
  });

  it('flushSave waits for an in-flight save instead of returning early', () => {
    expect(canvasSource).toMatch(/saveWaitersRef/);
    expect(canvasSource).not.toMatch(
      /if\s*\(\s*saveInFlightRef\.current\s*\)\s*\{\s*return;\s*\}/,
    );
  });

  it('App awaits leaveFlushRef on popstate before setPathname', () => {
    expect(appSource).toMatch(/canvasLeaveFlushRef/);
    expect(appSource).toMatch(
      /await\s+canvasLeaveFlushRef\.current\?\.\(\)/,
    );
    expect(appSource).toMatch(
      /leaveFlushRef=\{canvasLeaveFlushRef\}/,
    );
    expect(appSource).toMatch(
      /finally\s*\{[\s\S]*setPathname\(nextPath\)/,
    );
  });
});
