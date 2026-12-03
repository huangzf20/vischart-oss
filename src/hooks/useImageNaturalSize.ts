import { useEffect, useState } from 'react';
import type { Size } from '../lib/backgroundTransform';

/** Load natural width/height for a displayable image URL. */
export function useImageNaturalSize(src: string | undefined): Size | null {
  const [size, setSize] = useState<Size | null>(null);

  useEffect(() => {
    if (!src) {
      setSize(null);
      return;
    }

    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (!cancelled) {
        setSize({ width: image.naturalWidth, height: image.naturalHeight });
      }
    };
    image.onerror = () => {
      if (!cancelled) {
        setSize(null);
      }
    };
    image.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  return size;
}
