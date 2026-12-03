import { useEffect, useRef, useState } from 'react';
import type { ArtboardSize, CanvasDocument } from '../lib/canvasModel';
import { renderSlideThumbnailDataUrl } from '../lib/canvasExport';

function slideThumbnailKey(
  document: CanvasDocument,
  slideId: string,
  fallbackArtboard: ArtboardSize,
): string {
  const slide = document.slides.find((entry) => entry.id === slideId);
  if (!slide) {
    return slideId;
  }

  const artboard = slide.artboard ?? document.artboard ?? fallbackArtboard;
  return JSON.stringify({ artboard, slide });
}

export function useSlideThumbnails(
  document: CanvasDocument,
  artboardSize: ArtboardSize,
  enabled: boolean,
): Record<string, string> {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const cacheKeysRef = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    const slideIds = new Set(document.slides.map((slide) => slide.id));

    const timer = globalThis.setTimeout(() => {
      void (async () => {
        for (const slide of document.slides) {
          if (cancelled) {
            return;
          }

          const key = slideThumbnailKey(document, slide.id, artboardSize);
          if (cacheKeysRef.current[slide.id] === key) {
            continue;
          }

          try {
            const dataUrl = await renderSlideThumbnailDataUrl(
              document,
              slide.id,
              artboardSize,
            );
            if (cancelled) {
              return;
            }

            cacheKeysRef.current[slide.id] = key;
            setThumbnails((current) => ({ ...current, [slide.id]: dataUrl }));
          } catch {
            // Keep the placeholder when a slide fails to render.
          }
        }

        if (cancelled) {
          return;
        }

        setThumbnails((current) => {
          const next: Record<string, string> = {};
          for (const slideId of slideIds) {
            if (current[slideId]) {
              next[slideId] = current[slideId];
            }
          }
          return next;
        });

        for (const slideId of Object.keys(cacheKeysRef.current)) {
          if (!slideIds.has(slideId)) {
            delete cacheKeysRef.current[slideId];
          }
        }
      })();
    }, 350);

    return () => {
      cancelled = true;
      globalThis.clearTimeout(timer);
    };
  }, [document, artboardSize, enabled]);

  return thumbnails;
}
