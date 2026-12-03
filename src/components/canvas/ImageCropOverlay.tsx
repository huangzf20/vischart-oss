import { Check, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ImageElement } from '../../lib/canvasModel';
import {
  alignRotatedCropFrame,
  commitCropRect,
  cropImageRect,
  moveCropRect,
  resizeCropRect,
  rotateVector,
  type CropHandle,
  type CropRect,
} from '../../lib/imageCrop';
import { coverImageCrop, type ImageCrop } from '../../lib/imageStyle';
import { loadCachedImageElement } from '../../lib/imageElementCache';
import { useRecoloredSvgSrc } from '../../hooks/useRecoloredSvgSrc';
import styles from './ImageCropOverlay.module.css';

type ImageCropOverlayProps = {
  element: ImageElement;
  onCancel: () => void;
  onCommit: (result: { crop: ImageCrop; frame: CropRect }) => void;
  /** Resolved display URL (`asset:` refs already signed). */
  src: string;
  zoomScale: number;
};

type DragSession = {
  handle: CropHandle | 'move';
  origin: { x: number; y: number };
  startPointer: { x: number; y: number };
  startRect: CropRect;
};

const HANDLES: { cursor: string; handle: CropHandle }[] = [
  { handle: 'top-left', cursor: 'nwse-resize' },
  { handle: 'top-right', cursor: 'nesw-resize' },
  { handle: 'bottom-right', cursor: 'nwse-resize' },
  { handle: 'bottom-left', cursor: 'nesw-resize' },
];

function elementFrame(element: ImageElement): CropRect {
  return {
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
  };
}

/**
 * Canva-style crop: the full source image is revealed behind a dimmed backdrop
 * and the crop window is resized from its corners. Confirming turns the crop
 * window into the element frame, so the image is never rescaled.
 *
 * Author: Mike
 */
export function ImageCropOverlay({
  element,
  onCancel,
  onCommit,
  src,
  zoomScale,
}: ImageCropOverlayProps) {
  // Measuring stays on the original URL — a recolor never changes the geometry.
  const paintedSrc = useRecoloredSvgSrc(src, element.colorMap);
  const [imageRect, setImageRect] = useState<CropRect | null>(null);
  const [rect, setRect] = useState<CropRect | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const rectRef = useRef<CropRect | null>(null);
  const imageRectRef = useRef<CropRect | null>(null);
  const elementRef = useRef(element);
  const commitRef = useRef(onCommit);
  const cancelRef = useRef(onCancel);
  elementRef.current = element;
  commitRef.current = onCommit;
  cancelRef.current = onCancel;
  rectRef.current = rect;
  imageRectRef.current = imageRect;

  useEffect(() => {
    let cancelled = false;
    const frame = elementFrame(element);

    void loadCachedImageElement(src).then((image) => {
      if (cancelled) {
        return;
      }
      const crop =
        element.crop ??
        (image
          ? coverImageCrop(
              { width: image.naturalWidth, height: image.naturalHeight },
              frame,
            )
          : { x: 0, y: 0, width: 1, height: 1 });
      setImageRect(cropImageRect(frame, crop));
      setRect(frame);
    });

    return () => {
      cancelled = true;
    };
    // Re-initializing on every frame tweak would fight the drag; the overlay is
    // keyed by element id and closed before the frame changes elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [element.id, src]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelRef.current();
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        const currentRect = rectRef.current;
        const currentImageRect = imageRectRef.current;
        if (currentRect && currentImageRect) {
          commitRef.current(
            buildCropCommit(elementRef.current, currentRect, currentImageRect),
          );
        }
      }
    };

    globalThis.document.addEventListener('keydown', handleKeyDown);
    return () => globalThis.document.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!imageRect || !rect) {
    return null;
  }

  const center = {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
  };
  const strokeWidth = 2 / zoomScale;
  const handleSize = 14 / zoomScale;
  const backgroundSize = `${imageRect.width}px ${imageRect.height}px`;

  const startDrag = (
    event: React.PointerEvent<HTMLElement>,
    handle: CropHandle | 'move',
  ) => {
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      handle,
      origin: handleOrigin(rect, handle),
      startPointer: { x: event.clientX, y: event.clientY },
      startRect: rect,
    };
  };

  const moveDrag = (event: React.PointerEvent<HTMLElement>) => {
    const session = dragRef.current;
    if (!session) {
      return;
    }
    const delta = rotateVector(
      {
        x: (event.clientX - session.startPointer.x) / zoomScale,
        y: (event.clientY - session.startPointer.y) / zoomScale,
      },
      -element.rotation,
    );

    if (session.handle === 'move') {
      setRect(moveCropRect(session.startRect, imageRect, delta));
      return;
    }

    setRect(
      resizeCropRect(session.startRect, imageRect, session.handle, {
        x: session.origin.x + delta.x,
        y: session.origin.y + delta.y,
      }),
    );
  };

  const endDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) {
      return;
    }
    dragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return (
    <div
      className={styles.overlay}
      onPointerDown={(event) => event.stopPropagation()}
      style={{
        transform: `rotate(${element.rotation}deg)`,
        transformOrigin: `${center.x}px ${center.y}px`,
      }}
    >
      <div
        aria-hidden
        className={styles.backdrop}
        style={{
          backgroundImage: `url("${paintedSrc}")`,
          backgroundSize,
          height: imageRect.height,
          left: imageRect.x,
          top: imageRect.y,
          width: imageRect.width,
        }}
      >
        <div className={styles.scrim} />
      </div>

      <div
        className={styles.window}
        onPointerDown={(event) => startDrag(event, 'move')}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        style={{
          backgroundImage: `url("${paintedSrc}")`,
          backgroundPosition: `${imageRect.x - rect.x}px ${imageRect.y - rect.y}px`,
          backgroundSize,
          height: rect.height,
          left: rect.x,
          outlineWidth: strokeWidth,
          top: rect.y,
          width: rect.width,
        }}
      >
        {HANDLES.map(({ cursor, handle }) => {
          const isLeft = handle === 'top-left' || handle === 'bottom-left';
          const isTop = handle === 'top-left' || handle === 'top-right';
          return (
            <span
              className={styles.handle}
              key={handle}
              onPointerDown={(event) => startDrag(event, handle)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              style={{
                borderWidth: strokeWidth,
                cursor,
                height: handleSize,
                left: isLeft ? 0 : undefined,
                right: isLeft ? undefined : 0,
                top: isTop ? 0 : undefined,
                bottom: isTop ? undefined : 0,
                transform: `translate(${isLeft ? '-50%' : '50%'}, ${isTop ? '-50%' : '50%'})`,
                width: handleSize,
              }}
            />
          );
        })}
      </div>

      <div
        className={styles.actions}
        style={{
          left: rect.x + rect.width / 2,
          top: rect.y + rect.height + 12 / zoomScale,
          transform: `translateX(-50%) scale(${1 / zoomScale})`,
        }}
      >
        <button
          className={styles.cancel}
          onClick={() => onCancel()}
          onPointerDown={(event) => event.stopPropagation()}
          type="button"
        >
          <X aria-hidden size={14} strokeWidth={2.4} />
          Cancel
        </button>
        <button
          className={styles.confirm}
          onClick={() => onCommit(buildCropCommit(element, rect, imageRect))}
          onPointerDown={(event) => event.stopPropagation()}
          type="button"
        >
          <Check aria-hidden size={14} strokeWidth={2.4} />
          Done
        </button>
      </div>
    </div>
  );
}

function buildCropCommit(
  element: ImageElement,
  rect: CropRect,
  imageRect: CropRect,
): { crop: ImageCrop; frame: CropRect } {
  const { crop, frame } = commitCropRect(rect, imageRect);
  return {
    crop,
    frame: alignRotatedCropFrame(
      frame,
      { x: element.x + element.width / 2, y: element.y + element.height / 2 },
      element.rotation,
    ),
  };
}

/** Artboard position of the dragged corner (or the rect origin when moving). */
function handleOrigin(rect: CropRect, handle: CropHandle | 'move'): {
  x: number;
  y: number;
} {
  switch (handle) {
    case 'top-left':
      return { x: rect.x, y: rect.y };
    case 'top-right':
      return { x: rect.x + rect.width, y: rect.y };
    case 'bottom-left':
      return { x: rect.x, y: rect.y + rect.height };
    case 'bottom-right':
      return { x: rect.x + rect.width, y: rect.y + rect.height };
    default:
      return { x: rect.x, y: rect.y };
  }
}
