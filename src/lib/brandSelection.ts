import type { BrandSelection } from './brandModel';

export function parseBrandSelection(
  kind: unknown,
  id: unknown,
): BrandSelection | null {
  if ((kind !== 'preset' && kind !== 'custom') || typeof id !== 'string') {
    return null;
  }
  const trimmed = id.trim();
  if (!trimmed) {
    return null;
  }
  return { kind, id: trimmed };
}

export function brandSelectionColumns(selection: BrandSelection | null): {
  brand_id: string | null;
  brand_kind: 'custom' | 'preset' | null;
} {
  if (!selection) {
    return { brand_id: null, brand_kind: null };
  }
  return { brand_id: selection.id, brand_kind: selection.kind };
}
