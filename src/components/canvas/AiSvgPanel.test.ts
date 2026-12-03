import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('AiSvgPanel source contract', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const panel = readFileSync(join(dir, 'AiSvgPanel.tsx'), 'utf8');
  const imagePanel = readFileSync(join(dir, 'AiImagePanel.tsx'), 'utf8');

  it('adds SVG as the third AI Image tab', () => {
    expect(imagePanel).toMatch(
      /\{ id: 'generate', label: 'Generation' \}[\s\S]*\{ id: 'edit', label: 'Editing' \}[\s\S]*\{ id: 'svg', label: 'SVG' \}/,
    );
    expect(imagePanel).toMatch(/<AiSvgPanel/);
  });

  it('offers icon and illustration with SVG-specific controls', () => {
    expect(panel).toMatch(/Icon/);
    expect(panel).toMatch(/Illustration/);
    expect(panel).toMatch(/Style/);
    expect(panel).not.toMatch(/Complexity/);
    expect(panel).toMatch(/>Colors</);
    expect(panel).toMatch(/AiThemeColorsField/);
    expect(panel).not.toMatch(/Ref Brand/);
    expect(panel).toMatch(/styles\.svgModelRow/);
    expect(panel).toMatch(/styles\.svgControls/);
    expect(panel).toMatch(/Generate SVG/);
    expect(panel).not.toMatch(/<select/);
  });

  it('lets the user pick the dedicated SVG model and sends it with the request', () => {
    expect(panel).toMatch(/<span>Model<\/span>/);
    expect(panel).toMatch(/AI_SVG_MODELS/);
    expect(panel).toMatch(/DEFAULT_AI_SVG_MODEL/);
    expect(panel).toMatch(/model,/);
  });

  it('locks icons to 1:1 and limits illustration ratios to the model list', () => {
    expect(panel).toMatch(/assetType === 'icon'/);
    expect(panel).toMatch(/ratioValueFromAspect\('1:1'\)/);
    expect(panel).toMatch(/AiImageRatioPicker/);
    expect(panel).toMatch(/ratios=\{availableRatios\}/);
    expect(panel).toMatch(/aspectRatiosForSvgModel\(model\)/);
  });

  it('generates, inserts, and refreshes a shared AI asset', () => {
    expect(panel).toMatch(/generateSvgUserAsset/);
    expect(panel).toMatch(/onInsertImage/);
    expect(panel).toMatch(/await onGenerated\(\)/);
  });

  it('optimizes SVG prompts and blocks generation while optimization runs', () => {
    expect(panel).toMatch(/AiPromptField/);
    expect(panel).toMatch(/optimizeUserPrompt/);
    expect(panel).toMatch(/kind:\s*'svg'/);
    expect(panel).toMatch(/optimizingPrompt/);
    expect(panel).toMatch(/disabled=\{[\s\S]{0,100}optimizingPrompt/);
  });
});
