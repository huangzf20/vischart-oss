import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const componentUrl = new URL('./ColorPickerPopover.tsx', import.meta.url);
const stylesUrl = new URL('./ColorPickerPopover.module.css', import.meta.url);
const source = existsSync(componentUrl) ? readFileSync(componentUrl, 'utf8') : '';
const stylesSource = existsSync(stylesUrl) ? readFileSync(stylesUrl, 'utf8') : '';

describe('ColorPickerPopover palette contract', () => {
  it('lists the active brand colors above the palettes', () => {
    expect(source).toContain('useBrandPickerColors');
    expect(source).toContain('Brand');
    expect(source.indexOf('brandColorRow')).toBeLessThan(source.indexOf('>Palettes<'));
  });

  it('hides the brand row when no brand is selected', () => {
    expect(source).toContain('brandColors.length > 0');
  });

  it('labels every palette strip with its category name', () => {
    expect(source).toContain('styles.paletteGroup');
    expect(source).toContain('{group.name}');
  });

  it('exposes palette selection as a committed color', () => {
    expect(source).toContain('onCommit?.(color)');
    expect(source).not.toContain('onPointerDown={() => handlePaletteColorClick(color)}');
  });

  it('keeps wheel scrolling inside the panel so the anchor cannot move mid-click', () => {
    expect(stylesSource).toMatch(/\.panel\s*\{[^}]*overscroll-behavior:\s*contain/);
  });

  it('widens hovered swatches', () => {
    expect(stylesSource).toMatch(/\.paletteSwatch:hover\s*\{[^}]*flex-grow:\s*1\.6/);
  });

  it('contains no Chinese UI copy', () => {
    expect(source).not.toMatch(/[\u3400-\u9fff]/);
  });
});
