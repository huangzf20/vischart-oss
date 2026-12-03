import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panelUrl = new URL('./BrandPanel.tsx', import.meta.url);
const editorUrl = new URL('./BrandEditor.tsx', import.meta.url);
const source = existsSync(panelUrl) ? readFileSync(panelUrl, 'utf8') : '';
const editorSource = existsSync(editorUrl) ? readFileSync(editorUrl, 'utf8') : '';

describe('BrandPanel UI contract', () => {
  it('shows a preview and explicit destructive apply action', () => {
    expect(source).toContain('Apply to canvas');
    expect(source).toContain('<ConfirmDialog');
    expect(source).toContain(
      'Applying this brand will restyle everything on the canvas. Continue?',
    );
    expect(source).not.toContain('This will refresh all canvas content. Continue?');
    expect(source).toContain('No default font');
  });

  it('manages brands in place instead of on a separate page', () => {
    expect(source).toContain('createBrand');
    expect(source).toContain('updateBrand');
    expect(source).toContain('duplicateBrand');
    expect(source).toContain('deleteBrand');
    expect(source).toContain('Presets are read-only.');
  });

  it('confirms brand delete with ConfirmDialog instead of window.confirm', () => {
    expect(source).toContain('Delete "');
    expect(source).toContain('danger');
    expect(source).not.toMatch(/window\.confirm|globalThis\.confirm/);
  });

  it('blocks applying a brand that has unsaved edits', () => {
    expect(source).toContain('disabled={busy || dirty}');
    expect(source).toContain('Save your changes before applying them to the canvas.');
  });

  it('edits guidelines, fonts, and colors from the canvas panel', () => {
    for (const label of ['Guidelines', 'Fonts', 'Colors', 'Chart', 'Series Colors']) {
      expect(editorSource).toContain(label);
    }
    expect(editorSource).not.toContain('Chart colors');
    expect(editorSource).toContain('Add from library');
    expect(editorSource).toContain('Add from local');
    expect(editorSource).toContain('Upload a font');
    expect(editorSource).toContain('Font Family Name');
    expect(editorSource).toContain('Default text color');
    expect(editorSource).toContain('Default shape color');
  });

  it('reuses the existing font and color controls instead of native inputs', () => {
    expect(editorSource).toContain('<FontFamilyPicker');
    // Library adder hides the Brand tab; chart typography shows it.
    expect(editorSource).toContain(
      '<FontFamilyPicker onChange={handleAddLibraryFont} value={libraryFontValue} />',
    );
    expect(editorSource).toContain('brandFonts={brandFonts}');
    expect(editorSource).toContain('<ColorPickerPopover');
    expect(editorSource).not.toContain("type=\"color\"");
    expect(editorSource).toContain('hiddenFileInput');
  });

  it('hides the brand color shortcuts inside the brand editor itself', () => {
    expect(editorSource).toContain('<BrandPickerColorsProvider value={NO_BRAND_COLORS}>');
  });

  it('sets the selected library font as default so Save can enable', () => {
    expect(editorSource).toContain('setDefaultFontId');
    expect(editorSource).toContain('setDefaultFontId(created.id)');
    expect(editorSource).toContain('setDefaultFontId(existing.id)');
  });

  it('surfaces font upload errors next to the upload control', () => {
    expect(editorSource).toContain('fontUploadError');
    expect(editorSource).toContain('styles.uploadError');
    expect(editorSource).toContain('setFontUploadError');
  });

  it('updates the brand font list immediately after upload or library add', () => {
    expect(editorSource).toContain('onFontsChange');
    expect(editorSource).toContain('replaceBrandFont');
    expect(source).toContain('fontsOverride');
    expect(source).toContain('onFontsChange={setFontsOverride}');
  });

  it('extracts up to five brand colors from an uploaded image', () => {
    expect(editorSource).toContain('extractDominantColorsFromImage(file, 5)');
    expect(editorSource).toContain('accept="image/*"');
    expect(editorSource).toContain('From Image');
    expect(editorSource.match(/onImageUpload=/g)).toHaveLength(2);
    expect(editorSource).not.toContain('BRAND_PRESET_PALETTES');
  });

  it('adds colors straight from the picker instead of a separate Add color button', () => {
    expect(editorSource).not.toContain('Add color');
    expect(editorSource).toContain('placeholderIcon="plus"');
    expect(editorSource).toContain('styles.addColorChip');
    expect(editorSource).toContain('onCommit={(color) => {');
    expect(editorSource).toContain('onAdd([color])');
  });

  it('adds the latest live-picked color when clicking outside closes the picker', () => {
    expect(editorSource).toContain('pickedColorRef.current = next');
    expect(editorSource).toContain('onAdd([pickedColorRef.current])');
  });

  it('configures map fill and border colors inside the Chart section', () => {
    for (const label of ['Map', 'Fill color', 'Border color']) {
      expect(editorSource).toContain(label);
    }
    expect(editorSource).toContain('mapAreaColor');
    expect(editorSource).toContain('mapBorderColor');
    expect(editorSource).toMatch(/draft\.mapAreaColor\s*\|\|\s*draft\.mapBorderColor/);
    expect(editorSource.match(/<ColorPickerPopover/g)).toHaveLength(2);
    expect(editorSource).not.toContain('type="color"');
  });

  it('configures chart typography fonts inside the Chart section', () => {
    for (const label of ['Typography', 'Title', 'Value labels', 'X axis', 'Y axis', 'Legend']) {
      expect(editorSource).toContain(label);
    }
    expect(editorSource).toContain('chartFonts');
    expect(editorSource).toContain('CHART_FONT_FIELDS');
    expect(editorSource).toMatch(/Object\.keys\(draft\.chartFonts\)\.length\s*>\s*0/);
  });

  it('collects guidelines as one free text field', () => {
    expect(editorSource).toContain('brandGuidelinesToText');
    expect(editorSource).toContain('GUIDELINES_PLACEHOLDER');
    expect(editorSource.match(/<textarea/g)).toHaveLength(1);
    expect(editorSource).not.toContain('Additional notes');
  });

  it('contains no Chinese UI copy', () => {
    expect(source).not.toMatch(/[\u3400-\u9fff]/);
    expect(editorSource).not.toMatch(/[\u3400-\u9fff]/);
  });
});
