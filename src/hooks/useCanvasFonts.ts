import { useEffect, useMemo, useState } from 'react';
import type { BrandFont } from '../lib/brandModel';
import type { CanvasDocument } from '../lib/canvasModel';
import {
  googleFamiliesFromBrandFonts,
  loadBrandFonts,
  loadCanvasFontAssets,
  registerCanvasFontAssets,
} from '../lib/brandFonts';
import { collectCanvasDocumentGoogleFontFaces } from '../lib/fonts';
import { preloadGoogleFonts } from '../lib/googleFonts';

/**
 * Loads the fonts a document needs.
 *
 * Keyed on the fonts themselves rather than the document: dragging and zooming
 * replace the document object on every frame, and depending on it re-ran the
 * asset registration and Google Fonts preload dozens of times a second.
 *
 * Returns whether the current document's fonts have finished loading, so share
 * and template previews can wait before painting (ECharts snapshots glyphs).
 *
 * Author: Mike
 */
export function useCanvasFonts(canvasDocument: CanvasDocument): boolean {
  const fontAssets = canvasDocument.fontAssets ?? [];
  // Register before collecting Google faces so uploaded families are not
  // treated as Google Fonts (share / template pages never call useBrandFonts).
  registerCanvasFontAssets(fontAssets);
  const googleFaces = collectCanvasDocumentGoogleFontFaces(canvasDocument);

  const signature = `${fontAssets
    .map((asset) => `${asset.family}:${asset.faces.length}`)
    .join('|')}::${googleFaces.join('|')}`;

  // Re-read through the signature so the effect body sees current values
  // without listing the arrays (new identities every render) as dependencies.
  const payload = useMemo(() => ({ fontAssets, googleFaces }), [signature]);
  const [readySignature, setReadySignature] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadCanvasFontAssets(payload.fontAssets),
      preloadGoogleFonts(payload.googleFaces),
    ])
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) {
          setReadySignature(signature);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [payload, signature]);

  return readySignature === signature;
}

/**
 * Loads Brand kit fonts as soon as the API list arrives, so picker samples and
 * canvas text can use them before they are copied into `fontAssets`.
 *
 * Author: Mike
 */
export function useBrandFonts(fonts: BrandFont[] | undefined): void {
  const list = fonts ?? [];
  const signature = list
    .map((font) => `${font.id}:${font.source}:${font.family}:${font.faces.length}`)
    .join('|');
  const payload = useMemo(() => list, [signature]);

  useEffect(() => {
    if (payload.length === 0) {
      return;
    }
    void loadBrandFonts(payload).then(() =>
      preloadGoogleFonts(googleFamiliesFromBrandFonts(payload)),
    );
  }, [payload]);
}
