import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EChartPreview } from '../EChartPreview';
import { ErrorBoundary } from '../ErrorBoundary';
import type { CanvasElement } from '../../lib/canvasModel';
import {
  createDefaultShapeText,
  isLineLikeShape,
  shapeSupportsRichContent,
} from '../../lib/canvasModel';
import { shapeTextContentBox } from '../../lib/shapeText';
import { computeBackgroundDrawRect, type Rect } from '../../lib/backgroundTransform';
import { useImageNaturalSize } from '../../hooks/useImageNaturalSize';
import { useRecoloredSvgSrc } from '../../hooks/useRecoloredSvgSrc';
import {
  chartBoxDropShadowCss,
  chartBoxShadowCss,
  resolveChartBoxStyle,
} from '../../lib/chartBoxStyle';
import {
  arrowHeadSize,
  arrowShaftEnds,
  buildArrowHeadPath,
  evenOddShapeKinds,
  isPathShape,
  resolveShapeStrokeStyle,
  shapePathBuilders,
  shapeStrokeDasharrayCss,
  strokePathBuilders,
} from '../../lib/canvasShapes';
import { CANVAS_BODY_FONT_FAMILY } from '../../lib/fonts';
import { getBoxFillStyle, getFallbackSolidColor, getTextPaintStyle } from '../../lib/gradientPaint';
import { isGradientValue } from '../../lib/colorPalettes';
import { resolveTextDecoration } from '../../lib/textDecoration';
import { isCanvasIconSrc } from '../../lib/canvasIconSvg';
import { shapeFillPattern } from '../../lib/shapePattern';
import { PatternTileDef } from './PatternTileDef';
import type { ResizeHandle } from '../../lib/resizeFrame';
import { computeCurvedTextLayout, CurvedTextView } from './CurvedTextView';
import { CanvasIconView } from './CanvasIconView';
import { CanvasImageView } from './CanvasImageView';
import { ShapeGradientDefs } from './ShapeGradientDefs';
import type { DragState } from './types';
import { ResizeHandles } from './ResizeHandles';
import styles from './CanvasElementView.module.css';

type CanvasElementViewProps = {
  element: CanvasElement;
  /**
   * Resolved display URL for image elements and shape fill images
   * (`asset:` → signed URL). The canonical src may still be an `asset:` ref.
   */
  displaySrc?: string;
  interactionDisabled?: boolean;
  /** When false, double-click does not open the in-place text editor. */
  allowTextEdit?: boolean;
  isSelected: boolean;
  isTextResizing?: boolean;
  /** When true, selection border/handles are rendered outside the clipped content layer. */
  selectionChromeExternal?: boolean;
  showResizeHandles?: boolean;
  showRotateHandle?: boolean;
  /** Artboard CSS zoom; forwarded to chart previews for DPR matching. */
  zoomScale?: number;
  onAutoSize?: (size: { height: number; width?: number }) => void;
  onContentChange?: (content: string) => void;
  onContextMenu?: (event: React.MouseEvent<HTMLElement>) => void;
  onEditingChange?: (editing: boolean) => void;
  onPointerDown: (
    event: React.PointerEvent<HTMLElement>,
    mode: DragState['mode'],
    handle?: ResizeHandle,
  ) => void;
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: () => void;
  /** Selection is applied on pointerdown; onSelect is used when entering text edit. */
  onSelect: () => void;
  zIndex: number;
};

function syncTextareaHeight(textarea: HTMLTextAreaElement, boxWidth: number) {
  textarea.style.width = `${boxWidth}px`;
  textarea.style.height = 'auto';
  const height = textarea.scrollHeight;
  textarea.style.height = `${height}px`;
  return height;
}

/**
 * Fill image as a paint server covering the whole frame. The shape geometry that carries
 * it never changes, so panning repaints the entire shape instead of vacating a region the
 * scaled artboard then fails to invalidate (which left a smear of the image edge behind).
 * Until natural size loads, fall back to a plain cover fit.
 */
function shapeFillImagePattern(
  element: Extract<CanvasElement, { type: 'shape' }>,
  src: string,
  patternId: string,
  rect: Rect | null,
) {
  const box = rect ?? { x: 0, y: 0, width: element.width, height: element.height };
  return (
    <pattern
      height={element.height}
      id={patternId}
      patternUnits="userSpaceOnUse"
      width={element.width}
      x={0}
      y={0}
    >
      <image
        height={Math.max(0, box.height)}
        href={src}
        preserveAspectRatio={rect ? 'none' : 'xMidYMid slice'}
        width={Math.max(0, box.width)}
        x={box.x}
        y={box.y}
      />
    </pattern>
  );
}

function renderShape(
  element: Extract<CanvasElement, { type: 'shape' }>,
  fillImageSrc?: string,
  fillImageRect: Rect | null = null,
) {
  const pattern = shapeFillPattern(element);
  const texturePatternId = `${element.id}-fill-texture`;
  const textureDef = pattern ? (
    <PatternTileDef
      id={texturePatternId}
      ink={pattern.ink}
      pattern={pattern.pattern}
      scale={pattern.scale}
    />
  ) : null;
  const opacity = element.opacity ?? 1;
  const dropShadow = chartBoxDropShadowCss(element.shadow);
  const boxShadow = chartBoxShadowCss(element.shadow);
  const stroke = element.stroke ?? '#4285f4';
  const strokeWidth = element.strokeWidth ?? 2;
  const strokeStyle = resolveShapeStrokeStyle(element);
  const dash = shapeStrokeDasharrayCss(strokeStyle, strokeWidth);
  const fill = element.fill ?? 'transparent';
  const radius = element.radius ?? 0;
  const centerY = element.height / 2;
  const lineStart = strokeWidth / 2;
  const lineEnd = Math.max(lineStart, element.width - strokeWidth / 2);
  const fillGradientId = `${element.id}-fill-gradient`;
  const isFillGradient = isGradientValue(fill) && fill !== 'transparent';
  const resolvedFill = isFillGradient ? `url(#${fillGradientId})` : fill;

  if (isLineLikeShape(element.shapeKind)) {
    if (element.shapeKind === 'arc' || element.shapeKind === 'curve') {
      return (
        <svg
          className={styles.shapeSvg}
          role="img"
          aria-label={element.name}
          style={dropShadow ? { filter: dropShadow } : undefined}
        >
          <path
            d={strokePathBuilders[element.shapeKind](
              element.width,
              element.height,
              strokeWidth / 2,
            )}
            fill="none"
            opacity={opacity}
            stroke={stroke}
            strokeDasharray={dash}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={strokeWidth}
          />
        </svg>
      );
    }

    const isArrow = element.shapeKind === 'arrow';
    const arrowHead = element.arrowHead ?? 'end';
    const hasStartHead = isArrow && (arrowHead === 'start' || arrowHead === 'both');
    const hasEndHead = isArrow && (arrowHead === 'end' || arrowHead === 'both');
    const headSize = isArrow ? arrowHeadSize(strokeWidth) : 0;
    const shaft = arrowShaftEnds(lineStart, lineEnd, headSize, {
      start: hasStartHead,
      end: hasEndHead,
    });

    return (
      <svg
        className={styles.shapeSvg}
        role="img"
        aria-label={element.name}
        style={dropShadow ? { filter: dropShadow } : undefined}
      >
        <line
          opacity={opacity}
          stroke={stroke}
          strokeDasharray={dash}
          strokeLinecap={isArrow ? 'butt' : 'round'}
          strokeWidth={strokeWidth}
          x1={shaft.startX}
          x2={shaft.endX}
          y1={centerY}
          y2={centerY}
        />
        {hasStartHead ? (
          <path
            d={buildArrowHeadPath(lineStart, centerY, 'left', headSize)}
            fill={stroke}
            opacity={opacity}
          />
        ) : null}
        {hasEndHead ? (
          <path
            d={buildArrowHeadPath(lineEnd, centerY, 'right', headSize)}
            fill={stroke}
            opacity={opacity}
          />
        ) : null}
      </svg>
    );
  }

  if (element.shapeKind === 'circle') {
    const size = Math.min(element.width, element.height);
    const radius = Math.max(0, size / 2 - strokeWidth / 2);
    const patternId = `${element.id}-fill-pattern`;
    return (
      <svg
        className={styles.shapeSvg}
        role="img"
        aria-label={element.name}
        style={dropShadow ? { filter: dropShadow } : undefined}
      >
        {isFillGradient || fillImageSrc || textureDef ? (
          <defs>
            {isFillGradient ? <ShapeGradientDefs id={fillGradientId} value={fill} /> : null}
            {fillImageSrc
              ? shapeFillImagePattern(element, fillImageSrc, patternId, fillImageRect)
              : null}
            {textureDef}
          </defs>
        ) : null}
        <ellipse
          cx={element.width / 2}
          cy={element.height / 2}
          fill={resolvedFill}
          opacity={opacity}
          rx={radius}
          ry={radius}
          stroke="none"
        />
        {fillImageSrc || textureDef ? (
          <ellipse
            cx={element.width / 2}
            cy={element.height / 2}
            fill={`url(#${fillImageSrc ? patternId : texturePatternId})`}
            opacity={opacity}
            rx={radius}
            ry={radius}
            stroke="none"
          />
        ) : null}
        <ellipse
          cx={element.width / 2}
          cy={element.height / 2}
          fill="none"
          opacity={opacity}
          rx={radius}
          ry={radius}
          stroke={stroke}
          strokeDasharray={dash}
          strokeWidth={strokeWidth}
        />
      </svg>
    );
  }

  if (isPathShape(element.shapeKind)) {
    const inset = strokeWidth / 2;
    const path = shapePathBuilders[element.shapeKind](
      element.width,
      element.height,
      inset,
      radius,
    );
    const fillRule = evenOddShapeKinds.has(element.shapeKind) ? 'evenodd' : 'nonzero';
    const patternId = `${element.id}-fill-pattern`;
    return (
      <svg
        className={styles.shapeSvg}
        role="img"
        aria-label={element.name}
        viewBox={`0 0 ${element.width} ${element.height}`}
        preserveAspectRatio="none"
        style={dropShadow ? { filter: dropShadow } : undefined}
      >
        {isFillGradient || fillImageSrc || textureDef ? (
          <defs>
            {isFillGradient ? <ShapeGradientDefs id={fillGradientId} value={fill} /> : null}
            {fillImageSrc
              ? shapeFillImagePattern(element, fillImageSrc, patternId, fillImageRect)
              : null}
            {textureDef}
          </defs>
        ) : null}
        <path
          d={path}
          fill={resolvedFill}
          fillRule={fillRule}
          opacity={opacity}
          stroke="none"
        />
        {fillImageSrc || textureDef ? (
          <path
            d={path}
            fill={`url(#${fillImageSrc ? patternId : texturePatternId})`}
            fillRule={fillRule}
            opacity={opacity}
            stroke="none"
          />
        ) : null}
        <path
          d={path}
          fill="none"
          opacity={opacity}
          stroke={stroke}
          strokeDasharray={dash}
          strokeLinejoin="round"
          strokeWidth={strokeWidth}
        />
      </svg>
    );
  }

  return (
    <div
      aria-label={element.name}
      className={styles.shapeRect}
      role="img"
      style={{
        ...getBoxFillStyle(fill),
        borderColor: stroke,
        borderRadius: radius,
        borderStyle: strokeStyle,
        borderWidth: strokeWidth,
        opacity,
        ...(boxShadow ? { boxShadow } : null),
      }}
    >
      {fillImageSrc ? (
        <div
          aria-hidden
          className={styles.shapeFillImage}
          style={{
            backgroundImage: `url("${fillImageSrc}")`,
            ...(fillImageRect
              ? {
                  backgroundPosition: `${fillImageRect.x}px ${fillImageRect.y}px`,
                  backgroundSize: `${Math.max(0, fillImageRect.width)}px ${Math.max(0, fillImageRect.height)}px`,
                }
              : {
                  // Natural size not ready yet — plain fit against the frame.
                  backgroundPosition: 'center',
                  backgroundSize:
                    element.fillImage?.fit === 'contain' ? 'contain' : 'cover',
                }),
          }}
        />
      ) : null}
      {textureDef ? (
        <svg aria-hidden className={styles.shapeFillTexture}>
          <defs>{textureDef}</defs>
          <rect fill={`url(#${texturePatternId})`} height="100%" width="100%" />
        </svg>
      ) : null}
    </div>
  );
}

/**
 * Stand-in for an element whose render threw. Keeps the element's frame and
 * z-order so the rest of the slide still lays out correctly, and stays
 * selectable so the user can delete or inspect it.
 */
function BrokenElementView({
  element,
  interactionDisabled,
  onPointerDown,
  zIndex,
}: Pick<
  CanvasElementViewProps,
  'element' | 'interactionDisabled' | 'onPointerDown' | 'zIndex'
>) {
  return (
    <div
      className={`${styles.object} ${styles.broken}`}
      onPointerDown={(event) => onPointerDown(event, 'move')}
      role="button"
      style={{
        height: element.height,
        left: element.x,
        pointerEvents: interactionDisabled ? 'none' : undefined,
        top: element.y,
        transform: `rotate(${element.rotation}deg)`,
        width: element.width,
        zIndex,
      }}
      tabIndex={0}
      title={`This ${element.type} could not be displayed.`}
    >
      <span>{element.type} unavailable</span>
    </div>
  );
}

export function CanvasElementView(props: CanvasElementViewProps) {
  return (
    <ErrorBoundary
      fallback={() => (
        <BrokenElementView
          element={props.element}
          interactionDisabled={props.interactionDisabled}
          onPointerDown={props.onPointerDown}
          zIndex={props.zIndex}
        />
      )}
      label={`canvas ${props.element.type} element ${props.element.id}`}
      resetKey={props.element}
    >
      <CanvasElementContent {...props} />
    </ErrorBoundary>
  );
}

function CanvasElementContent({
  element,
  displaySrc,
  interactionDisabled = false,
  allowTextEdit = true,
  isSelected,
  isTextResizing = false,
  selectionChromeExternal = false,
  showResizeHandles,
  showRotateHandle = true,
  zoomScale = 1,
  onAutoSize,
  onContentChange,
  onContextMenu,
  onEditingChange,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onSelect,
  zIndex,
}: CanvasElementViewProps) {
  const imageSrc =
    element.type === 'image' ? (displaySrc ?? element.src) : '';
  // SVG artwork honours `colorMap` on the canvas without a new stored image.
  const paintedImageSrc = useRecoloredSvgSrc(
    imageSrc,
    element.type === 'image' ? element.colorMap : undefined,
  );
  const shapeFillImageSrc =
    element.type === 'shape' && element.fillImage
      ? (displaySrc ?? element.fillImage.src)
      : undefined;
  const shapeFillImageSize = useImageNaturalSize(shapeFillImageSrc);
  const shapeFillImageRect =
    element.type === 'shape' && element.fillImage && shapeFillImageSize
      ? computeBackgroundDrawRect(
          { width: element.width, height: element.height },
          shapeFillImageSize,
          element.fillImage,
        )
      : null;
  const supportsShapeText =
    element.type === 'shape' && shapeSupportsRichContent(element.shapeKind);
  const shapeTextBox = element.type === 'shape' ? shapeTextContentBox(element) : null;
  const textRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef('');
  const isEditingRef = useRef(false);
  const [isEditing, setIsEditing] = useState(false);
  const textLayoutSignature =
    element.type === 'text'
      ? `${element.content}|${element.fontSize}|${element.fontWeight}|${element.align}|${element.width}|${element.fontFamily ?? ''}|${element.lineHeight ?? ''}|${element.letterSpacing ?? ''}|${element.curveAmount ?? 0}`
      : '';
  const syncedLayoutSignature = useRef('');

  useLayoutEffect(() => {
    if (
      element.type !== 'text' ||
      !onAutoSize ||
      isEditing ||
      isTextResizing
    ) {
      return;
    }

    if (syncedLayoutSignature.current === textLayoutSignature) {
      return;
    }

    syncedLayoutSignature.current = textLayoutSignature;

    const curveAmount = element.curveAmount ?? 0;
    if (curveAmount !== 0) {
      const layout = computeCurvedTextLayout(element, curveAmount);
      const widthChanged = Math.abs(element.width - layout.width) > 1;
      const heightChanged = Math.abs(element.height - layout.height) > 1;
      if (widthChanged || heightChanged) {
        onAutoSize({ width: layout.width, height: layout.height });
      }
      return;
    }

    if (!textRef.current) {
      return;
    }

    const nextHeight = textRef.current.offsetHeight;
    if (Math.abs(element.height - nextHeight) > 1) {
      onAutoSize({ height: nextHeight });
    }
  }, [
    element,
    textLayoutSignature,
    onAutoSize,
    isEditing,
    isTextResizing,
  ]);

  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    onEditingChange?.(isEditing);
    return () => {
      if (isEditing) {
        onEditingChange?.(false);
      }
    };
    // Only notify when editing state flips; parent may pass an unstable callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing || !editRef.current) {
      return;
    }

    const textarea = editRef.current;
    if (element.type === 'text') {
      syncTextareaHeight(textarea, element.width);
    }
    const frameId = requestAnimationFrame(() => {
      textarea.focus();
      textarea.select();
    });

    return () => cancelAnimationFrame(frameId);
  }, [isEditing, element.type, element.width]);

  const beginTextEdit = () => {
    if (interactionDisabled || isEditingRef.current) {
      return;
    }
    if (element.type !== 'text' && !supportsShapeText) {
      return;
    }

    onSelect();
    draftRef.current =
      element.type === 'text' ? element.content : (element.text?.content ?? '');
    syncedLayoutSignature.current = '';
    setIsEditing(true);
  };

  const commitTextEdit = () => {
    if (!isEditingRef.current) {
      return;
    }

    isEditingRef.current = false;
    onContentChange?.(draftRef.current);
    syncedLayoutSignature.current = '';
    setIsEditing(false);
  };

  const cancelTextEdit = () => {
    isEditingRef.current = false;
    setIsEditing(false);
  };

  const textStyle =
    element.type === 'text'
      ? {
          fontFamily: element.fontFamily ?? CANVAS_BODY_FONT_FAMILY,
          fontSize: element.fontSize,
          fontWeight: element.fontWeight,
          letterSpacing: element.letterSpacing,
          lineHeight: element.lineHeight,
          textAlign: element.align,
          textDecoration: resolveTextDecoration(element.underline, element.strikethrough),
          ...(isEditing
            ? { color: getFallbackSolidColor(element.color) }
            : getTextPaintStyle(element.color)),
        }
      : undefined;

  const shapeText = element.type === 'shape' ? element.text : undefined;
  // A shape being typed into for the first time has no stored text yet, so it is
  // styled with the same defaults the commit will use.
  const shapeTextStyleSource =
    element.type === 'shape' ? (shapeText ?? createDefaultShapeText()) : undefined;
  const shapeTextStyle = shapeTextStyleSource
    ? {
        fontFamily: shapeTextStyleSource.fontFamily ?? CANVAS_BODY_FONT_FAMILY,
        fontSize: shapeTextStyleSource.fontSize,
        fontWeight: shapeTextStyleSource.fontWeight,
        lineHeight: shapeTextStyleSource.lineHeight,
        textAlign: shapeTextStyleSource.align,
        ...(isEditing
          ? { color: getFallbackSolidColor(shapeTextStyleSource.color) }
          : getTextPaintStyle(shapeTextStyleSource.color)),
      }
    : undefined;
  const shapeTextBoxStyle = shapeTextBox
    ? {
        height: shapeTextBox.height,
        left: shapeTextBox.x,
        top: shapeTextBox.y,
        width: shapeTextBox.width,
      }
    : undefined;
  const shapeTextAlignItems = shapeText
    ? shapeText.verticalAlign === 'top'
      ? 'flex-start'
      : shapeText.verticalAlign === 'bottom'
        ? 'flex-end'
        : 'center'
    : 'center';

  const showInlineHandles =
    !selectionChromeExternal && (showResizeHandles ?? isSelected) && !isEditing;

  return (
    <div
      className={`${styles.object} ${styles[element.type]} ${isSelected ? styles.selected : ''}${selectionChromeExternal ? ` ${styles.selectionChromeExternal}` : ''}${isEditing ? ` ${styles.editing}` : ''}${!allowTextEdit && !interactionDisabled ? ` ${styles.geometryOnly}` : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        if (
          allowTextEdit &&
          (element.type === 'text' || supportsShapeText) &&
          event.detail >= 2
        ) {
          beginTextEdit();
          return;
        }
        // Selection is handled on pointerdown so Shift/Cmd toggle is not applied twice.
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        if (allowTextEdit) {
          beginTextEdit();
        }
      }}
      onPointerDown={(event) => {
        if (isEditing) {
          event.stopPropagation();
          return;
        }
        onPointerDown(event, 'move');
      }}
      onContextMenu={onContextMenu}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      role="button"
      style={{
        height: element.height,
        left: element.x,
        pointerEvents: interactionDisabled ? 'none' : undefined,
        top: element.y,
        transform: `rotate(${element.rotation}deg)`,
        width: element.width,
        zIndex: isEditing ? 9999 : zIndex,
        ...(element.type === 'text' &&
        element.backgroundColor &&
        element.backgroundColor !== 'transparent'
          ? getBoxFillStyle(element.backgroundColor)
          : null),
        ...(element.type === 'chart'
          ? (() => {
              const box = resolveChartBoxStyle(element);
              const shadow = chartBoxShadowCss(box.shadow);
              return {
                ...(box.backgroundColor &&
                box.backgroundColor !== 'transparent'
                  ? getBoxFillStyle(box.backgroundColor)
                  : null),
                borderRadius: box.borderRadius ?? 0,
                padding: box.padding ?? 0,
                ...(box.borderWidth && box.borderWidth > 0
                  ? {
                      borderColor: box.borderColor ?? '#d0d7e2',
                      borderStyle: 'solid' as const,
                      borderWidth: box.borderWidth,
                    }
                  : null),
                ...(shadow ? { boxShadow: shadow } : null),
              };
            })()
          : null),
      }}
      tabIndex={0}
    >
      {element.type === 'chart' ? (
        <EChartPreview
          chart={element}
          mapInteractive={isSelected}
          mapMotion={false}
          zoomScale={zoomScale}
        />
      ) : element.type === 'text' ? (
        isEditing ? (
          <textarea
            ref={editRef}
            aria-label="Edit text"
            className={styles.textEditor}
            defaultValue={draftRef.current}
            onBlur={commitTextEdit}
            onChange={(event) => {
              draftRef.current = event.target.value;
              const height = syncTextareaHeight(event.target, element.width);
              onAutoSize?.({ height });
            }}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Escape') {
                event.preventDefault();
                cancelTextEdit();
              }
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            style={{ ...textStyle, width: element.width }}
          />
        ) : (element.curveAmount ?? 0) !== 0 ? (
          <CurvedTextView
            element={element}
            layout={computeCurvedTextLayout(element, element.curveAmount ?? 0)}
            showGuide={isSelected}
          />
        ) : (
          <div ref={textRef} className={styles.textContent} style={textStyle}>
            {element.content}
          </div>
        )
      ) : element.type === 'shape' ? (
        <>
          {renderShape(element, shapeFillImageSrc, shapeFillImageRect)}
          {isEditing ? (
            <div className={styles.shapeTextBox} style={shapeTextBoxStyle}>
              <textarea
                ref={editRef}
                aria-label="Edit shape text"
                className={styles.shapeTextEditor}
                defaultValue={draftRef.current}
                onBlur={commitTextEdit}
                onChange={(event) => {
                  draftRef.current = event.target.value;
                }}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    cancelTextEdit();
                  }
                }}
                onPointerDown={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
                style={shapeTextStyle ?? undefined}
              />
            </div>
          ) : shapeText && shapeText.content ? (
            <div
              className={styles.shapeTextBox}
              style={{ ...shapeTextBoxStyle, alignItems: shapeTextAlignItems }}
            >
              <div className={styles.shapeTextContent} style={shapeTextStyle}>
                {shapeText.content}
              </div>
            </div>
          ) : null}
        </>
      ) : element.type === 'image' && isCanvasIconSrc(imageSrc) ? (
        <CanvasIconView
          color={element.color}
          colorMap={element.colorMap}
          fit={element.fit}
          opacity={element.opacity}
          src={imageSrc}
        />
      ) : element.type === 'image' ? (
        <CanvasImageView element={element} src={paintedImageSrc} />
      ) : null}
      {showInlineHandles ? (
        <div className={styles.handlesLayer}>
          <ResizeHandles
            zoomScale={zoomScale}
            onPointerDown={(event, handle) => onPointerDown(event, 'resize', handle)}
            onRotatePointerDown={
              showRotateHandle ? (event) => onPointerDown(event, 'rotate') : undefined
            }
            showRotateHandle={showRotateHandle}
          />
        </div>
      ) : null}
    </div>
  );
}
