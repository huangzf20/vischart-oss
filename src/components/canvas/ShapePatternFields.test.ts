import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Author: Mike */

const here = dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(join(here, file), 'utf8');

const fields = read('ShapePatternFields.tsx');
const content = read('ShapeContentFields.tsx');
const inspector = read('ElementInspector.tsx');

describe('shape pattern fields', () => {
  it('sits above Fill Image and only on shapes that can hold one', () => {
    const shapeBranch = inspector.slice(inspector.indexOf("element.type === 'shape'"));
    const patternIndex = shapeBranch.indexOf('<ShapePatternFields');
    const contentIndex = shapeBranch.indexOf('<ShapeContentFields');

    expect(patternIndex).toBeGreaterThan(0);
    expect(contentIndex).toBeGreaterThan(patternIndex);
    expect(shapeBranch.slice(0, patternIndex)).toMatch(
      /shapeSupportsRichContent\(element\.shapeKind\) \? \($/m,
    );
  });

  it('offers a pattern, its ink and a size slider', () => {
    expect(fields).toContain('<span>Pattern</span>');
    expect(fields).toContain('<span>Pattern color</span>');
    expect(fields).toContain('<span>Pattern size</span>');
    // The slider is meaningless without a pattern, so it stays hidden until one is picked.
    expect(fields).toMatch(/pattern \? \([\s\S]*?Pattern size/);
  });

  it('previews with the picked ink instead of one derived from the fill', () => {
    expect(fields).toMatch(/<ChartPatternPicker[\s\S]*?ink=\{ink\}/);
  });

  it('clears the pattern paint entirely when set back to None', () => {
    expect(fields).toContain(
      "{ fillPattern: null, fillPatternColor: undefined, fillPatternScale: undefined }",
    );
  });
});

describe('shape pattern and fill image stay mutually exclusive', () => {
  it('drops the fill image when a pattern is picked', () => {
    expect(fields).toContain('{ fillImage: undefined, fillPattern: next }');
  });

  it('drops the pattern when a fill image is picked', () => {
    expect(content).toContain("fillImage: { src, fit: 'cover' }, fillPattern: null");
  });
});
