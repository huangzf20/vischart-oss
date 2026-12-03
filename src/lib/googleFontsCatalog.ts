/**
 * Server-side Google Fonts catalog helpers for AI text rewrite validation.
 * Author: Mike
 */

import fontMetadataJson from '../../public/google-fonts-metadata.json?raw';
import type { GoogleFontCategory } from './googleFonts';
import type { ResolvedGoogleFont } from './aiTextRewrite';

type GoogleFontAxis = {
  tag: string;
  min: number;
  max: number;
};

type GoogleFontMetadataEntry = {
  axes?: GoogleFontAxis[];
  category: string;
  family: string;
  fonts: Record<string, unknown>;
};

type GoogleFontsMetadata = {
  familyMetadataList: GoogleFontMetadataEntry[];
};

function normalizeCategory(category: string): GoogleFontCategory {
  switch (category) {
    case 'Serif':
    case 'Display':
    case 'Handwriting':
    case 'Monospace':
      return category;
    default:
      return 'Sans Serif';
  }
}

function parseWeights(fonts: Record<string, unknown>): number[] {
  return Object.keys(fonts)
    .filter((key) => !key.endsWith('i'))
    .map((key) => Number(key))
    .filter((weight) => Number.isFinite(weight))
    .sort((left, right) => left - right);
}

function parseWghtAxis(axes?: GoogleFontAxis[]): ResolvedGoogleFont['wghtAxis'] {
  const axis = axes?.find((entry) => entry.tag === 'wght');
  if (!axis) {
    return undefined;
  }
  return {
    min: Math.round(axis.min),
    max: Math.round(axis.max),
  };
}

export function createGoogleFontResolver(
  metadata: GoogleFontsMetadata,
): (family: string) => ResolvedGoogleFont | null {
  const byFamily = new Map(
    metadata.familyMetadataList.map((entry) => {
      const weights = parseWeights(entry.fonts);
      const resolved: ResolvedGoogleFont = {
        family: entry.family,
        category: normalizeCategory(entry.category),
        weights: weights.length > 0 ? weights : [400],
        wghtAxis: parseWghtAxis(entry.axes),
      };
      return [entry.family.toLowerCase(), resolved] as const;
    }),
  );

  return (family: string) => byFamily.get(family.trim().toLowerCase()) ?? null;
}

let cachedResolver: ((family: string) => ResolvedGoogleFont | null) | null = null;

/** Parse the bundled Google Fonts metadata once for server validation. */
export function getGoogleFontResolver(): (family: string) => ResolvedGoogleFont | null {
  if (cachedResolver) {
    return cachedResolver;
  }

  const payload = JSON.parse(fontMetadataJson) as GoogleFontsMetadata;
  cachedResolver = createGoogleFontResolver(payload);
  return cachedResolver;
}
