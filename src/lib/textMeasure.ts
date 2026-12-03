import type { CanvasFrame } from './canvasModel';
import { CANVAS_BODY_FONT_FAMILY } from './fonts';
import type { ResizeHandle } from './resizeFrame';

export const DEFAULT_TEXT_LINE_HEIGHT = 1.04;
const TEXT_LINE_HEIGHT = DEFAULT_TEXT_LINE_HEIGHT;
export const DEFAULT_TEXT_LETTER_SPACING = 'normal';
const DEFAULT_TEXT_LETTER_SPACING_EM = 0;

type TextMetricsInput = {
  content: string;
  fontFamily?: string;
  fontSize: number;
  fontWeight: number;
  letterSpacing?: number | string;
};

export function resolveTextLetterSpacing(letterSpacing?: number | string): string {
  if (letterSpacing === undefined) {
    return DEFAULT_TEXT_LETTER_SPACING;
  }
  if (typeof letterSpacing === 'number') {
    return `${letterSpacing}px`;
  }
  return letterSpacing;
}

export function readLetterSpacingEm(
  letterSpacing: number | string | undefined,
  fontSize: number,
): number {
  if (letterSpacing === undefined) {
    return DEFAULT_TEXT_LETTER_SPACING_EM;
  }
  if (typeof letterSpacing === 'number') {
    return letterSpacing / fontSize;
  }
  const trimmed = letterSpacing.trim();
  if (trimmed.endsWith('em')) {
    return Number.parseFloat(trimmed) || DEFAULT_TEXT_LETTER_SPACING_EM;
  }
  if (trimmed.endsWith('px')) {
    return (Number.parseFloat(trimmed) || 0) / fontSize;
  }
  const parsed = Number.parseFloat(trimmed);
  return Number.isNaN(parsed) ? DEFAULT_TEXT_LETTER_SPACING_EM : parsed;
}

export function formatLetterSpacingEm(value: number): string | undefined {
  if (Math.abs(value - DEFAULT_TEXT_LETTER_SPACING_EM) < 0.0001) {
    return undefined;
  }
  return `${Math.round(value * 1000) / 1000}em`;
}

function createTextProbe(content: string, text: TextMetricsInput, width?: number) {
  const probe = document.createElement('div');
  probe.textContent = content || ' ';
  const rules = [
    'position:fixed',
    'left:-9999px',
    'top:-9999px',
    'visibility:hidden',
    'white-space:pre-wrap',
    'word-break:break-word',
    'overflow-wrap:anywhere',
    `line-height:${TEXT_LINE_HEIGHT}`,
    `letter-spacing:${resolveTextLetterSpacing(text.letterSpacing)}`,
    `font-size:${text.fontSize}px`,
    `font-weight:${text.fontWeight}`,
    `font-family:${text.fontFamily ?? CANVAS_BODY_FONT_FAMILY}`,
    'box-sizing:border-box',
  ];

  if (width !== undefined) {
    rules.push(`width:${width}px`);
  } else {
    rules.push('width:max-content');
  }

  probe.style.cssText = rules.join(';');
  document.body.appendChild(probe);
  return probe;
}

export function measureTextWidth(text: TextMetricsInput): number {
  if (typeof document === 'undefined') {
    return 120;
  }

  const probe = createTextProbe(text.content, text);
  const width = Math.ceil(probe.offsetWidth);
  probe.remove();
  return width;
}

export function measureTextHeight(text: TextMetricsInput, width: number): number {
  if (typeof document === 'undefined') {
    return text.fontSize * TEXT_LINE_HEIGHT;
  }

  const probe = createTextProbe(text.content, text, width);
  const height = Math.ceil(probe.offsetHeight);
  probe.remove();
  return height;
}

export function measureTextElementSize(text: TextMetricsInput): { width: number; height: number } {
  const width = measureTextWidth(text);
  const height = measureTextHeight(text, width);
  return { width, height };
}

export function measureTextLayout(
  text: TextMetricsInput,
  width: number,
): { width: number; height: number } {
  return {
    width,
    height: measureTextHeight(text, width),
  };
}

export function resolveTextLineHeightPx(
  fontSize: number,
  lineHeight?: number | string,
): number {
  if (lineHeight === undefined) {
    return fontSize * TEXT_LINE_HEIGHT;
  }
  if (typeof lineHeight === 'number') {
    return fontSize * lineHeight;
  }
  const trimmed = lineHeight.trim();
  if (trimmed.endsWith('px')) {
    return Number.parseFloat(trimmed) || fontSize * TEXT_LINE_HEIGHT;
  }
  const parsed = Number.parseFloat(trimmed);
  return Number.isNaN(parsed) ? fontSize * TEXT_LINE_HEIGHT : fontSize * parsed;
}

function breakOversizedWord(
  word: string,
  maxWidth: number,
  measureWidth: (text: string) => number,
): string[] {
  if (word.length === 0) {
    return [''];
  }

  const lines: string[] = [];
  let current = '';
  for (const char of word) {
    const candidate = current + char;
    if (current && measureWidth(candidate) > maxWidth) {
      lines.push(current);
      current = char;
    } else {
      current = candidate;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function wrapParagraph(
  paragraph: string,
  maxWidth: number,
  measureWidth: (text: string) => number,
): string[] {
  if (paragraph.length === 0) {
    return [''];
  }

  if (measureWidth(paragraph) <= maxWidth) {
    return [paragraph];
  }

  const tokens = paragraph.split(/(\s+)/);
  const lines: string[] = [];
  let current = '';

  for (const token of tokens) {
    if (!token) {
      continue;
    }

    if (!current) {
      if (/^\s+$/.test(token) || measureWidth(token) <= maxWidth) {
        current = token;
        continue;
      }

      const broken = breakOversizedWord(token, maxWidth, measureWidth);
      lines.push(...broken.slice(0, -1));
      current = broken[broken.length - 1] ?? '';
      continue;
    }

    const candidate = current + token;
    if (measureWidth(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }

    lines.push(current);
    current = '';

    // Soft-wrap whitespace stays on the previous line; don't start the next with it.
    if (/^\s+$/.test(token)) {
      continue;
    }

    if (measureWidth(token) <= maxWidth) {
      current = token;
      continue;
    }

    const broken = breakOversizedWord(token, maxWidth, measureWidth);
    lines.push(...broken.slice(0, -1));
    current = broken[broken.length - 1] ?? '';
  }

  if (current || lines.length === 0) {
    lines.push(current);
  }

  return lines;
}

/** Wrap text like canvas CSS: white-space:pre-wrap; overflow-wrap:anywhere. */
export function wrapTextLines(
  content: string,
  maxWidth: number,
  measureWidth: (text: string) => number,
): string[] {
  if (maxWidth <= 0) {
    return content.split('\n');
  }

  return content.split('\n').flatMap((paragraph) => wrapParagraph(paragraph, maxWidth, measureWidth));
}

const MIN_TEXT_FONT_SIZE = 8;

export function scaleTextFontSizeForResize(
  startFontSize: number,
  startFrame: Pick<CanvasFrame, 'width' | 'height'>,
  nextFrame: Pick<CanvasFrame, 'width' | 'height'>,
  handle: ResizeHandle,
): number {
  const scaleX = nextFrame.width / startFrame.width;
  const scaleY = nextFrame.height / startFrame.height;
  const horizontal = handle.includes('e') || handle.includes('w');
  const vertical = handle.includes('n') || handle.includes('s');

  // Left/right handles only change text box width (wrapping); keep font size.
  if (horizontal && !vertical) {
    return startFontSize;
  }

  let scale = scaleY;
  if (horizontal && vertical) {
    scale = Math.sqrt(scaleX * scaleY);
  }

  const nextFontSize = Math.max(MIN_TEXT_FONT_SIZE, startFontSize * scale);
  return Math.round(nextFontSize * 10) / 10;
}
