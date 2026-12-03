import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** @author Mike */

const componentDirectory = dirname(fileURLToPath(import.meta.url));
const shapeStyleSource = readFileSync(join(componentDirectory, 'ShapeStyleFields.tsx'), 'utf8');
const inspectorSource = readFileSync(join(componentDirectory, 'ElementInspector.tsx'), 'utf8');
const canvasViewSource = readFileSync(join(componentDirectory, 'CanvasElementView.tsx'), 'utf8');
const exportSource = readFileSync(join(componentDirectory, '../../lib/canvasExport.ts'), 'utf8');

describe('shape shadow integration', () => {
  it('exposes the same shadow presets as chart and image chrome', () => {
    expect(shapeStyleSource).toContain('<span>Shadow</span>');
    expect(shapeStyleSource).toContain('CHART_BOX_SHADOW_PRESETS');
    expect(shapeStyleSource).toContain(
      'onChange({ shadow: event.target.value as ChartBoxShadowPreset })',
    );
    expect(inspectorSource).toContain("shadow={element.shadow ?? 'none'}");
  });

  it('follows the painted shape on the live canvas and in export', () => {
    expect(canvasViewSource).toContain('chartBoxDropShadowCss(element.shadow)');
    expect(canvasViewSource).toContain('chartBoxShadowCss(element.shadow)');
    expect(exportSource).toContain('paintCanvasBoxShadow(context, element.shadow');
  });
});
