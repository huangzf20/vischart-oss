import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * When no canvas element is selected, the right panel must show artboard/background
 * Properties (and AI), not the empty “Select a canvas object” prompt.
 */
describe('CanvasPage empty selection right panel', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'CanvasPage.tsx'),
    'utf8',
  );

  it('does not render the select-object empty inspector', () => {
    expect(source).not.toContain('Select a canvas object');
    expect(source).not.toContain('Drag, resize, and edit charts, text, or images here.');
  });

  it('shows ArtboardInspector whenever no element is selected', () => {
    expect(source).toMatch(
      /selectedElement\s*\?\s*\([\s\S]*ElementInspector[\s\S]*\)\s*:\s*\(\s*<ArtboardInspector/,
    );
    expect(source).not.toMatch(/isArtboardSelected\s*\?\s*<ArtboardInspector/);
  });
});
