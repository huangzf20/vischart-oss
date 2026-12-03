import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CanvasElementView } from './CanvasElementView';
import type { DragState } from './types';
import {
  getSlideBackgroundStyle,
  type ArtboardSize,
  type CanvasElement,
  type CanvasFrame,
  type CanvasSlide,
} from '../../lib/canvasModel';
import { computeFitZoom } from '../../lib/canvasViewport';
import { applyResize, clampFrameToArtboard, type ResizeHandle } from '../../lib/resizeFrame';
import styles from './StaticArtboard.module.css';

/**
 * Fit-to-container artboard. Studio preview can opt into move / resize; the
 * share-style read-only path stays a static scale of the slide.
 *
 * Author: Mike
 */

type StaticArtboardProps = {
  artboard: ArtboardSize;
  /** Resolved display URLs for `asset:` refs, when the caller has them. */
  assetUrlMap?: Record<string, string>;
  slide: CanvasSlide;
  interactive?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onElementFrameChange?: (
    id: string,
    frame: Pick<CanvasFrame, 'height' | 'width' | 'x' | 'y'>,
  ) => void;
};

type PreviewDrag = {
  frame: CanvasFrame;
  handle?: ResizeHandle;
  id: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
};

const noop = () => {};

function frameOf(element: CanvasElement): CanvasFrame {
  return {
    height: element.height,
    rotation: element.rotation,
    width: element.width,
    x: element.x,
    y: element.y,
  };
}

function framesEqual(
  left: Pick<CanvasFrame, 'height' | 'width' | 'x' | 'y'>,
  right: Pick<CanvasFrame, 'height' | 'width' | 'x' | 'y'>,
): boolean {
  return (
    left.x === right.x &&
    left.y === right.y &&
    left.width === right.width &&
    left.height === right.height
  );
}

export function StaticArtboard({
  artboard,
  assetUrlMap,
  slide,
  interactive = false,
  selectedElementId = null,
  onSelectElement,
  onElementFrameChange,
}: StaticArtboardProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(100);
  const [draftFrame, setDraftFrame] = useState<CanvasFrame | null>(null);
  const [draftElementId, setDraftElementId] = useState<string | null>(null);
  const dragRef = useRef<PreviewDrag | null>(null);
  const draftFrameRef = useRef<CanvasFrame | null>(null);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    const fit = () => {
      setZoom(computeFitZoom(artboard, stage));
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [artboard.height, artboard.width]);

  const zoomScale = zoom / 100;
  const fillStyle = getSlideBackgroundStyle(slide.background);
  const imageBackground = slide.background?.image;
  const imageSrc = imageBackground
    ? (assetUrlMap?.[imageBackground.src] ?? imageBackground.src)
    : null;

  const displayElements = useMemo(
    () =>
      slide.elements.map((element) =>
        draftElementId && draftFrame && element.id === draftElementId
          ? { ...element, ...draftFrame }
          : element,
      ),
    [draftElementId, draftFrame, slide.elements],
  );

  const commitDrag = () => {
    const drag = dragRef.current;
    const next = draftFrameRef.current;
    dragRef.current = null;
    draftFrameRef.current = null;
    setDraftFrame(null);
    setDraftElementId(null);
    if (!drag || !next || framesEqual(next, drag.frame)) {
      return;
    }
    onElementFrameChange?.(drag.id, {
      height: next.height,
      width: next.width,
      x: next.x,
      y: next.y,
    });
  };

  const startDrag = (
    event: React.PointerEvent<HTMLElement>,
    element: CanvasElement,
    mode: DragState['mode'],
    handle?: ResizeHandle,
  ) => {
    if (!interactive || mode === 'rotate') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onSelectElement?.(element.id);
    const frame = frameOf(element);
    dragRef.current = {
      frame,
      handle: mode === 'resize' ? handle : undefined,
      id: element.id,
      mode: mode === 'resize' ? 'resize' : 'move',
      startX: event.clientX,
      startY: event.clientY,
    };
    setDraftElementId(element.id);
    draftFrameRef.current = frame;
    setDraftFrame(frame);

    const pointerId = event.pointerId;
    const move = (moveEvent: PointerEvent) => {
      const active = dragRef.current;
      if (!active || moveEvent.pointerId !== pointerId) {
        return;
      }
      const deltaX = (moveEvent.clientX - active.startX) / zoomScale;
      const deltaY = (moveEvent.clientY - active.startY) / zoomScale;
      const next =
        active.mode === 'resize' && active.handle
          ? applyResize(active.frame, active.handle, deltaX, deltaY)
          : {
              ...active.frame,
              x: active.frame.x + deltaX,
              y: active.frame.y + deltaY,
            };
      const clamped = clampFrameToArtboard(next, artboard);
      draftFrameRef.current = clamped;
      setDraftFrame(clamped);
    };
    const stop = (stopEvent: PointerEvent) => {
      if (stopEvent.pointerId !== pointerId) {
        return;
      }
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      commitDrag();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  return (
    <div className={styles.stage} ref={stageRef}>
      <div
        className={styles.scaleFrame}
        style={{
          height: `${Math.round(artboard.height * zoomScale)}px`,
          width: `${Math.round(artboard.width * zoomScale)}px`,
        }}
      >
        <div
          className={interactive ? `${styles.artboard} ${styles.interactive}` : styles.artboard}
          onPointerDown={(event) => {
            if (!interactive) {
              return;
            }
            const target = event.target as HTMLElement | null;
            if (target === event.currentTarget || target?.closest(`.${styles.background}`)) {
              onSelectElement?.(null);
            }
          }}
          style={{
            height: `${artboard.height}px`,
            transform: `scale(${zoomScale})`,
            transformOrigin: 'top left',
            width: `${artboard.width}px`,
          }}
        >
          <div className={styles.background} style={fillStyle}>
            {imageSrc ? (
              <div
                className={styles.backgroundImage}
                style={{
                  backgroundImage: `url("${imageSrc}")`,
                  backgroundSize: imageBackground?.fit ?? 'cover',
                }}
              />
            ) : null}
          </div>

          {displayElements.map((element, index) => (
            <CanvasElementView
              allowTextEdit={false}
              element={element}
              interactionDisabled={!interactive}
              isSelected={interactive && element.id === selectedElementId}
              key={element.id}
              showResizeHandles={interactive && element.id === selectedElementId}
              showRotateHandle={false}
              zoomScale={zoomScale}
              onPointerDown={(event, mode, handle) => startDrag(event, element, mode, handle)}
              onPointerMove={noop}
              onPointerUp={noop}
              onSelect={() => onSelectElement?.(element.id)}
              zIndex={index + 1}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
