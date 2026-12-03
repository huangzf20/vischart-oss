import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./CanvasPage.module.css', import.meta.url), 'utf8');

function ruleBody(selector: string) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
}

function zIndex(selector: string): number {
  const match = ruleBody(selector).match(/\bz-index\s*:\s*(-?\d+)\s*;/);
  return match ? Number(match[1]) : 0;
}

describe('canvas interaction layers', () => {
  it('keeps content hit testing unchanged while selection handles stay above every element', () => {
    expect(zIndex('.artboardContent')).toBeLessThan(zIndex('.artboardOutsideDim'));
    expect(ruleBody('.artboardChrome')).toMatch(/\bz-index\s*:\s*2147483647\s*;/);
    expect(zIndex('.artboardChrome')).toBeGreaterThan(zIndex('.artboardOutsideDim'));
  });
});
