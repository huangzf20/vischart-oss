import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * When an image is selected, AI Assistant should reuse the AI Images editing
 * controls (actions + prompt + conditional ratio/quality/style) and apply via
 * generateUserAsset onto the selected element.
 */
describe('AiAssistantPanel image editing', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(dir, 'AiAssistantPanel.tsx'), 'utf8');

  it('routes image selection through the shared edit form', () => {
    expect(source).toMatch(/AiImageEditForm/);
    expect(source).toMatch(/element\?\.type === ['"]image['"]/);
    expect(source).toMatch(/onReplaceImage/);
    expect(source).toMatch(/imageDisplaySrc/);
  });

  it('does not keep the generic image suggestion chips path for images', () => {
    expect(source).not.toMatch(/assistantSuggestions\.image/);
    expect(source).not.toMatch(/Generate new image/);
  });
});

describe('AiImageEditForm shared editing controls', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(dir, 'AiImageEditForm.tsx'), 'utf8');

  it('exposes every edit action, prompt, and conditional controls', () => {
    expect(source).toMatch(/AI_IMAGE_EDIT_ACTIONS/);
    expect(source).toMatch(/editActionSupportsQuality\(editAction\)/);
    expect(source).toMatch(/editActionSupportsRatio\(editAction\)/);
    expect(source).toMatch(/aria-label="Edit instructions"/);
    expect(source).toMatch(/buildAiImageEditGenerateInput/);
    expect(source).toMatch(/generateUserAsset/);
  });
});
