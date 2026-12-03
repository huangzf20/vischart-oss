import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./CanvasPage.tsx', import.meta.url), 'utf8');

describe('CanvasPage Brand integration', () => {
  it('applies the active brand only on new insertion paths', () => {
    expect(source).toContain('applyBrandToNewElement(element, activeBrand)');
    expect(source).toContain('addNewBrandedElement(current, nextElement)');
    expect(source).not.toMatch(
      /pasteCanvasElements[\s\S]{0,500}applyBrandToNewElement|duplicateCanvasElements[\s\S]{0,500}applyBrandToNewElement/,
    );
  });

  it('keeps text combo template fonts instead of applying the brand default', () => {
    expect(source).toContain(
      'commitDocument((current) => addCanvasElements(current, nextElements));',
    );
    expect(source).not.toContain('addNewBrandedElements');
  });

  it('commits whole-document application as one history step', () => {
    expect(source).toContain(
      'commitDocument((current) => applyBrandToDocument(current, activeBrand))',
    );
  });

  it('restores and persists brand selection on the project, not in localStorage', () => {
    expect(source).toContain('project.brandSelection ?? null');
    expect(source).toContain('updateProjectBrand(project.id, selection)');
    expect(source).toContain('brandSelection,');
    expect(source).not.toContain('getBrandSelection()');
    expect(source).not.toContain('storeBrandSelection');
    expect(source).not.toContain('localStorage');
  });
});
