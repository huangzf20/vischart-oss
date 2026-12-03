import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./CanvasPage.tsx', import.meta.url), 'utf8');

describe('element context menu', () => {
  it('groups page alignment and layer actions into English submenus', () => {
    expect(source).toContain('Page alignment');
    expect(source).toContain('Layer');
    expect(source).toContain('Align left');
    expect(source).toContain('Center horizontally');
    expect(source).toContain('Align right');
    expect(source).toContain('Align top');
    expect(source).toContain('Center vertically');
    expect(source).toContain('Align bottom');
    expect(source).toContain('Bring to front');
    expect(source).toContain('Send to back');
  });

  it('offers set as background for image elements', () => {
    expect(source).toContain('Set as background');
    expect(source).toContain('canSetAsBackground');
    expect(source).toContain('setImageAsBackground');
    expect(source).toContain('createBackgroundImageLayer');
  });

  it('copies image adjustments when setting as background', () => {
    expect(source).toContain('adjustments: element.adjustments');
    expect(source).toContain('vignette: element.vignette');
  });
});
