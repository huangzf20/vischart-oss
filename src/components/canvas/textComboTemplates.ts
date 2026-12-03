import type { GoogleFontCategory } from '../../lib/googleFonts';
import { buildGoogleFontFamilyValue } from '../../lib/googleFonts';

export type TextComboLayer = {
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontFamily: string;
  fontCategory: GoogleFontCategory;
  fontSize: number;
  fontWeight: number;
  color: string;
  align?: 'left' | 'center' | 'right';
  /** -100..100; same semantics as TextElement.curveAmount */
  curveAmount?: number;
};

export type TextComboTemplate = {
  id: string;
  label: string;
  width: number;
  height: number;
  layers: TextComboLayer[];
};

export function textComboFontValue(layer: TextComboLayer): string {
  return buildGoogleFontFamilyValue(layer.fontFamily, layer.fontCategory);
}

export function collectTextComboFontFamilies(templates: TextComboTemplate[]): string[] {
  const families = new Set<string>();
  for (const template of templates) {
    for (const layer of template.layers) {
      families.add(layer.fontFamily);
    }
  }
  return [...families];
}

