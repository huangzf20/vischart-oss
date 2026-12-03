import { describe, expect, it } from 'vitest';
import { scaleTextFontSizeForResize, wrapTextLines } from './textMeasure';

describe('scaleTextFontSizeForResize', () => {
  it('keeps font size when resizing with left or right handles', () => {
    expect(
      scaleTextFontSizeForResize(28, { width: 200, height: 80 }, { width: 290, height: 80 }, 'e'),
    ).toBe(28);
    expect(
      scaleTextFontSizeForResize(28, { width: 200, height: 80 }, { width: 120, height: 80 }, 'w'),
    ).toBe(28);
  });

  it('keeps fractional font sizes for smooth corner resizing', () => {
    const fontSize = scaleTextFontSizeForResize(
      28,
      { width: 200, height: 80 },
      { width: 290, height: 116 },
      'se',
    );

    expect(fontSize).toBe(40.6);
  });

  it('allows canvas text to scale beyond generation defaults on corner resize', () => {
    const fontSize = scaleTextFontSizeForResize(
      80,
      { width: 200, height: 80 },
      { width: 300, height: 120 },
      'se',
    );

    expect(fontSize).toBe(120);
  });
});

describe('wrapTextLines', () => {
  const measure = (text: string) => text.length * 10;

  it('wraps at word boundaries to fit max width', () => {
    expect(wrapTextLines('Revenue grew 28% as search accelerated.', 260, measure)).toEqual([
      'Revenue grew 28% as search',
      'accelerated.',
    ]);
  });

  it('preserves explicit newlines like pre-wrap', () => {
    expect(wrapTextLines('hello\nworld', 1000, measure)).toEqual(['hello', 'world']);
  });

  it('breaks oversized words to fit max width', () => {
    expect(wrapTextLines('abcdefghij', 50, measure)).toEqual(['abcde', 'fghij']);
  });

  it('keeps empty lines from consecutive newlines', () => {
    expect(wrapTextLines('a\n\nb', 1000, measure)).toEqual(['a', '', 'b']);
  });
});
