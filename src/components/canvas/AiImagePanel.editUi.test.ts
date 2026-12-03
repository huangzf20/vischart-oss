import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('AiImagePanel editing controls', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const panelSource = readFileSync(join(dir, 'AiImagePanel.tsx'), 'utf8');
  const formSource = readFileSync(join(dir, 'AiImageEditForm.tsx'), 'utf8');

  it('uses the shared edit form on the edit tab', () => {
    expect(panelSource).toMatch(/AiImageEditForm/);
  });

  it('clears panel submitError when switching tabs so generate failures do not leak into Editing', () => {
    // Generation failures share panel-level submitError with edit-file read errors.
    // Switching tabs (incl. openInEditTab) must clear it, or the credits error sticks on Editing.
    expect(panelSource).toMatch(
      /const switchTab = useCallback\(\(next:[\s\S]*?setSubmitError\(null\)[\s\S]*?setTab\(next\)/,
    );
    expect(panelSource).toMatch(/switchTab\('edit'\)/);
    expect(panelSource).toMatch(/onClick=\{\(\) => switchTab\(item\.id\)\}/);
  });

  it('shows quality for enhance and ratio for expand', () => {
    expect(formSource).toMatch(/editActionSupportsQuality\(editAction\)/);
    expect(formSource).toMatch(/editActionSupportsRatio\(editAction\)/);
    expect(formSource).toMatch(/aria-label="Quality"/);
    expect(formSource).toMatch(/ariaLabel="Target ratio"/);
  });

  it('keeps the edit prompt visible for the Gateway actions', () => {
    expect(formSource).toMatch(/aria-label="Edit instructions"/);
    expect(formSource).toMatch(/editActionSupportsPrompt\(editAction\)/);
  });

  it('hides the prompt for the Recraft utility actions but still requires Apply', () => {
    expect(formSource).toMatch(/showsPrompt \?[\s\S]{0,400}aria-label="Edit instructions"/);
    // Apply stays enabled by the selected action alone once the prompt is hidden.
    expect(formSource).toMatch(/disabled=\{[\s\S]{0,120}showsPrompt && !editAction/);
  });

  it('shows an error when To SVG or Upscale is clicked on an SVG source', () => {
    expect(formSource).toMatch(/isSvgAiImageSource/);
    expect(formSource).toMatch(/editActionAcceptsSvgSource\(action\.value\)/);
    expect(formSource).toMatch(/handleSelectAction/);
    expect(formSource).toMatch(/needs a PNG, JPG or WebP image/);
    expect(formSource).toMatch(/setSubmitError\(svgSourceBlockedMessage/);
  });

  it('labels utility results with the action name in the version strip', () => {
    const assistantSource = readFileSync(join(dir, 'AiAssistantPanel.tsx'), 'utf8');
    expect(formSource).toMatch(/onResult\(generated, editAction\)/);
    expect(assistantSource).toMatch(/aiImageEditActionLabel/);
    expect(assistantSource).toMatch(/appendEditVersion\(current, \{[\s\S]{0,120}label/);
  });

  it('passes the source media type so SVG detection is reliable', () => {
    expect(panelSource).toMatch(/mediaType/);
  });

  it('limits generate and edit prompt inputs with the shared prompt cap', () => {
    expect(panelSource).toMatch(/AI_IMAGE_MAX_PROMPT_CHARS/);
    expect(panelSource).toMatch(/AiPromptField/);
    expect(formSource).toMatch(/AI_IMAGE_EDIT_MAX_PROMPT_CHARS/);
    expect(formSource).toMatch(/maxLength=\{AI_IMAGE_EDIT_MAX_PROMPT_CHARS\}/);
  });

  it('optimizes generation prompts without adding the action to editing', () => {
    expect(panelSource).toMatch(/optimizeUserPrompt/);
    expect(panelSource).toMatch(/kind:\s*'image'/);
    expect(panelSource).toMatch(/optimizingPrompt/);
    expect(formSource).not.toMatch(/Optimize prompt/);
  });

  it('sends quality when applying an enhance edit', () => {
    expect(formSource).toMatch(/buildAiImageEditGenerateInput/);
    const requestSource = readFileSync(
      join(dir, '../../lib/aiImageEditRequest.ts'),
      'utf8',
    );
    expect(requestSource).toMatch(
      /usesSelectedQuality[\s\S]*?quality:\s*options\.quality/,
    );
  });
});
