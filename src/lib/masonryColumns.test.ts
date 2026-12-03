import { describe, expect, it } from 'vitest';
import { splitIntoMasonryColumns } from './masonryColumns';

describe('splitIntoMasonryColumns', () => {
  it('round-robins items into independent columns for waterfall layout', () => {
    expect(splitIntoMasonryColumns(['a', 'b', 'c', 'd', 'e'], 2)).toEqual([
      ['a', 'c', 'e'],
      ['b', 'd'],
    ]);
    expect(splitIntoMasonryColumns([1, 2, 3, 4, 5, 6], 3)).toEqual([
      [1, 4],
      [2, 5],
      [3, 6],
    ]);
  });

  it('returns empty columns when there are no items', () => {
    expect(splitIntoMasonryColumns([], 2)).toEqual([[], []]);
  });
});
