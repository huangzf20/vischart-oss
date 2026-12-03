import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const componentUrl = new URL('./FontFamilyPicker.tsx', import.meta.url);
const source = existsSync(componentUrl) ? readFileSync(componentUrl, 'utf8') : '';

describe('FontFamilyPicker UI contract', () => {
  it('labels Free Fonts and Recent tabs in English', () => {
    expect(source).toContain('Free Fonts');
    expect(source).toContain('Recent');
    expect(source).not.toContain('Recently Used');
    expect(source).not.toMatch(/>\s*All\s*</);
  });

  it('shows a Brand tab only when brandFonts is provided', () => {
    expect(source).toContain('brandFonts?: BrandFont[]');
    expect(source).toContain("showBrandTab = brandFonts !== undefined");
    expect(source).toMatch(/>\s*Brand\s*</);
  });

  it('keeps search inline, reserved in the toolbar, and interactive only on Free Fonts', () => {
    expect(source).toContain('styles.toolbar');
    expect(source).toContain('styles.searchInline');
    expect(source).toContain('searchInlineHidden');
    expect(source).toContain('disabled={!isFreeFontsTab}');
  });

  it('applies the face only to the preview sample so list names match across tabs', () => {
    expect(source).toContain('className={styles.optionSample}');
    expect(source).toContain('style={{ fontFamily: previewFontFamily }}');
    expect(source).not.toContain('optionLine} style={{ fontFamily');
  });

  it('contains no Chinese UI copy', () => {
    expect(source).not.toMatch(/[\u3400-\u9fff]/);
  });

  it('loads Google and uploaded brand fonts on select, not only CSS', () => {
    expect(source).toContain('loadBrandFonts');
    expect(source).toContain('function loadPickerFont');
    expect(source).toMatch(/handleSelect[\s\S]*loadPickerFont\(/);
  });
});
