import { useEffect, useMemo, useState } from 'react';
import {
  fetchSvgText,
  hasSvgColorOverrides,
  isSvgImageSrc,
  peekSvgText,
  recoloredSvgSrcFromText,
} from '../lib/canvasSvgImage';

type LoadedSvg = { src: string; text: string };

function peekLoaded(src: string, enabled: boolean): LoadedSvg | null {
  if (!enabled) {
    return null;
  }
  const text = peekSvgText(src);
  return text ? { src, text } : null;
}

/**
 * Display src for an image element, with its `colorMap` applied when the source
 * is SVG. Recoloring happens on the fly — nothing is written back to storage —
 * and the original src is painted until the markup is available.
 *
 * Author: Mike
 */
export function useRecoloredSvgSrc(
  src: string,
  colorMap?: Record<string, string>,
): string {
  const enabled = Boolean(src) && isSvgImageSrc(src) && hasSvgColorOverrides(colorMap);
  // Color edits arrive as a fresh object every keystroke of the picker.
  const colorMapKey = enabled ? JSON.stringify(colorMap) : '';
  const [loaded, setLoaded] = useState<LoadedSvg | null>(() => peekLoaded(src, enabled));

  useEffect(() => {
    if (!enabled) {
      setLoaded(null);
      return;
    }

    const cached = peekLoaded(src, enabled);
    if (cached) {
      setLoaded(cached);
      return;
    }

    let cancelled = false;
    void fetchSvgText(src).then((text) => {
      if (!cancelled) {
        setLoaded(text ? { src, text } : null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, src]);

  const recolored = useMemo(() => {
    if (!enabled || loaded?.src !== src) {
      return null;
    }
    return recoloredSvgSrcFromText(loaded.text, colorMap);
    // `colorMapKey` stands in for the unstable `colorMap` identity.
  }, [colorMapKey, enabled, loaded, src]);

  return recolored ?? src;
}
