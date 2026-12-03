import { describe, expect, it } from 'vitest';
import {
  buildIconQueryCandidates,
  MAX_ICON_QUERY_CANDIDATES,
} from './iconQueryCandidates';

describe('buildIconQueryCandidates', () => {
  it('keeps the draft keywords in similarity order and caps at ten', () => {
    const candidates = buildIconQueryCandidates({
      prompt: 'flat icon of revenue growth',
      query: 'revenue growth',
      queryFallbacks: [
        'growth',
        'trending up',
        'chart increase',
        'arrow up',
        'profit',
        'finance',
        'analytics',
        'bar chart',
        'money',
      ],
    });

    expect(candidates[0]).toBe('revenue-growth');
    expect(candidates[1]).toBe('growth');
    expect(candidates).toContain('trending-up');
    expect(candidates).toHaveLength(MAX_ICON_QUERY_CANDIDATES);
    expect(new Set(candidates).size).toBe(candidates.length);
    expect(candidates.every((candidate) => !candidate.includes(' '))).toBe(true);
  });

  it('derives single words and number variants when the draft gives no fallbacks', () => {
    const candidates = buildIconQueryCandidates({
      prompt: 'a simple line icon of a delivery truck',
      query: 'delivery trucks',
    });

    expect(candidates[0]).toBe('delivery-trucks');
    expect(candidates).toContain('delivery');
    expect(candidates).toContain('truck');
    expect(candidates.some((candidate) => candidate.includes('icon'))).toBe(false);
    expect(candidates.every((candidate) => !candidate.includes(' '))).toBe(true);
  });

  it('normalizes casing and punctuation and drops empty keywords', () => {
    const candidates = buildIconQueryCandidates({
      prompt: 'Vector ICON — Solar Panel!',
      query: '  Solar-Panel  ',
      queryFallbacks: ['SOLAR panel', 'renewable_energy'],
    });

    expect(candidates[0]).toBe('solar-panel');
    expect(candidates[1]).toBe('renewable-energy');
    expect(candidates.every((candidate) => !candidate.includes(' ') && !candidate.includes('_'))).toBe(
      true,
    );
  });

  it('rewrites space-separated phrases into Iconify kebab-case', () => {
    const candidates = buildIconQueryCandidates({
      prompt: 'address book icon',
      query: 'address book',
      queryFallbacks: ['ad circle filled', 'adjustments_bolt'],
    });

    expect(candidates[0]).toBe('address-book');
    expect(candidates).toContain('ad-circle-filled');
    expect(candidates).toContain('adjustments-bolt');
  });

  it('falls back to the generation prompt when no query is given', () => {
    const candidates = buildIconQueryCandidates({
      prompt: 'flat vector illustration of a wind turbine on a hill',
    });

    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates).toContain('wind');
    expect(candidates).toContain('turbine');
  });
});
