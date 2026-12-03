import { describe, expect, it } from 'vitest';
import {
  formatPhysicalValue,
  physicalToPx,
  pxToPhysical,
} from './displayUnits';

describe('displayUnits', () => {
  it('leaves px unchanged', () => {
    expect(physicalToPx(1080, 'px', 96)).toBe(1080);
    expect(pxToPhysical(1080, 'px', 96)).toBe(1080);
  });

  it('converts inches at 96 dpi', () => {
    expect(physicalToPx(1, 'in', 96)).toBe(96);
    expect(pxToPhysical(96, 'in', 96)).toBe(1);
  });

  it('converts mm and cm at 96 dpi', () => {
    expect(physicalToPx(25.4, 'mm', 96)).toBe(96);
    expect(physicalToPx(2.54, 'cm', 96)).toBe(96);
  });

  it('scales with dpi', () => {
    expect(physicalToPx(1, 'in', 300)).toBe(300);
    expect(physicalToPx(210, 'mm', 300)).toBe(Math.round(210 * (300 / 25.4)));
  });

  it('formats display values', () => {
    expect(formatPhysicalValue(1080, 'px')).toBe(1080);
    expect(formatPhysicalValue(96, 'in', 96)).toBe(1);
  });
});
