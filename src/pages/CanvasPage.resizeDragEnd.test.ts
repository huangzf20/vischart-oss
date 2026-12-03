import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Resize/move must end even when pointerup lands outside the artboard
 * (classic sticky-drag when releasing over the stage).
 */
describe('CanvasPage resize drag end', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'CanvasPage.tsx'),
    'utf8',
  );

  it('binds window-level pointer end while dragging', () => {
    expect(source).toContain("import { attachPointerDragEnd } from '../lib/attachPointerDragEnd'");
    expect(source).toContain('ensurePointerDragEnd()');
    expect(source).toContain('attachPointerDragEnd(');
  });

  it('stops drag from the stage pointerup path', () => {
    expect(source).toMatch(/onPointerUp=\{\(\) => \{[\s\S]*?stopDrag\(\);[\s\S]*?\}\}/);
  });

  it('aborts live drag when pointer buttons are released', () => {
    expect(source).toContain('event.buttons === 0');
  });
});
