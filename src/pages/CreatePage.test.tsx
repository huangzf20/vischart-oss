import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const createPageUrl = new URL('./CreatePage.tsx', import.meta.url);
const createPageSource = existsSync(createPageUrl) ? readFileSync(createPageUrl, 'utf8') : '';

const appUrl = new URL('../App.tsx', import.meta.url);
const appSource = existsSync(appUrl) ? readFileSync(appUrl, 'utf8') : '';

describe('CreatePage charts navigation', () => {
  it('accepts onOpenCharts and wires it to AppTopbar', () => {
    expect(createPageSource).toContain('onOpenCharts?: () => void;');
    expect(createPageSource).toContain('onOpenCharts,');
    expect(createPageSource).toContain('onOpenCharts={onOpenCharts}');
    expect(createPageSource).not.toContain('showChartsHint');
    expect(createPageSource).not.toContain('chartsHintVisible');
  });

  it('is connected from App to the charts route', () => {
    const createPageBlock = appSource.match(/<CreatePage[\s\S]*?\/>/)?.[0] ?? '';
    expect(createPageBlock).toContain('onOpenCharts={() => navigate(CHARTS_ROUTE)}');
  });
});

describe('CreatePage composer brand and size', () => {
  it('requires a brand and layout before generate and binds brand onto new projects', () => {
    expect(createPageSource).toContain('useState<BrandSelection | null>(null)');
    expect(createPageSource).toContain('withBrandSelection');
    expect(createPageSource).toContain('brandKind: brandSelection.kind');
    expect(createPageSource).toContain('brandId: brandSelection.id');
    expect(createPageSource).toContain(
      'useState<{ height: number; width: number } | null>(null)',
    );
    expect(createPageSource).toContain('<BrandPicker');
    expect(createPageSource).toContain('placeholder="Layout"');
    expect(createPageSource).toContain('Select a layout before generating.');
    expect(createPageSource).toContain('Select a brand before generating.');
    expect(createPageSource).toContain('ARTBOARD_PRESET_GROUPS');
    expect(createPageSource).not.toContain('COMPOSER_ARTBOARD_PRESET_GROUPS');
    expect(createPageSource).not.toContain('getBrandSelection()');
    expect(createPageSource).not.toContain('storeBrandSelection');
    expect(createPageSource).not.toContain('onCustomSize=');
    expect(createPageSource).not.toContain('placeholder="Style"');
  });

  it('places type picker first in the composer options row', () => {
    const optionsGroup = createPageSource.match(
      /className=\{styles\.optionsGroup\}>([\s\S]*?)<\/div>\s*<button[\s\S]*?blankCanvasButton/,
    )?.[1];
    expect(optionsGroup).toBeTruthy();
    const typeIndex = optionsGroup!.indexOf('<ArtboardPresetCascader');
    const pageCountIndex = optionsGroup!.indexOf('ariaLabel="Page count"');
    expect(typeIndex).toBeGreaterThanOrEqual(0);
    expect(pageCountIndex).toBeGreaterThan(typeIndex);
  });

  it('falls back to poster-normal for blank canvas when type is unset', () => {
    expect(createPageSource).toMatch(
      /const handleOpenBlankCanvas = \(\) => \{[\s\S]*?artboardSize \?\? DEFAULT_ARTBOARD/,
    );
  });
});
