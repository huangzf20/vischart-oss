import { describe, expect, it } from 'vitest';
import { brandSelectionColumns, parseBrandSelection } from './brandSelection';

describe('parseBrandSelection', () => {
  it('accepts preset and custom selections', () => {
    expect(parseBrandSelection('preset', 'business')).toEqual({
      kind: 'preset',
      id: 'business',
    });
    expect(parseBrandSelection('custom', ' brand-1 ')).toEqual({
      kind: 'custom',
      id: 'brand-1',
    });
  });

  it('rejects malformed pairs', () => {
    expect(parseBrandSelection('other', 'business')).toBeNull();
    expect(parseBrandSelection('preset', '')).toBeNull();
    expect(parseBrandSelection('custom', null)).toBeNull();
    expect(parseBrandSelection(null, 'business')).toBeNull();
  });
});

describe('brandSelectionColumns', () => {
  it('maps a selection to project columns and clears with null', () => {
    expect(brandSelectionColumns({ kind: 'preset', id: 'business' })).toEqual({
      brand_id: 'business',
      brand_kind: 'preset',
    });
    expect(brandSelectionColumns(null)).toEqual({
      brand_id: null,
      brand_kind: null,
    });
  });
});
