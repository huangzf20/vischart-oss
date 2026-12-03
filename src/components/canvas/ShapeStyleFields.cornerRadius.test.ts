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

describe('shape corner radius integration', () => {
  it('shows a radius control only when the selected shape supports it', () => {
    expect(shapeStyleSource).toContain('<span>Corner Radius</span>');
    expect(shapeStyleSource).toContain('showCornerRadius');
    expect(shapeStyleSource).toContain('onChange({ radius: Number(event.target.value) })');
    expect(inspectorSource).toContain(
      'showCornerRadius={shapeSupportsCornerRadius(element.shapeKind)}',
    );
    expect(inspectorSource).toContain('radius={element.radius ?? 0}');
  });

  it('passes the stored radius into both live and exported paths', () => {
    expect(canvasViewSource).toMatch(
      /shapePathBuilders\[element\.shapeKind\]\([\s\S]*?element\.width,[\s\S]*?element\.height,[\s\S]*?inset,[\s\S]*?radius,[\s\S]*?\)/,
    );
    expect(exportSource).toMatch(
      /shapePathBuilders\[element\.shapeKind\]\([\s\S]*?element\.width,[\s\S]*?element\.height,[\s\S]*?inset,[\s\S]*?element\.radius \?\? 0,[\s\S]*?\)/,
    );
  });
});
