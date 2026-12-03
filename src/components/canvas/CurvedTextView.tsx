import type { TextElement } from '../../lib/canvasModel';
import { CANVAS_BODY_FONT_FAMILY } from '../../lib/fonts';
import { getFallbackSolidColor } from '../../lib/gradientPaint';
import {
  computeCurvedTextLayout,
  type CurvedTextLayout,
} from '../../lib/curvedText';
import { resolveTextDecoration } from '../../lib/textDecoration';

export { computeCurvedTextLayout, type CurvedTextLayout };

type CurvedTextViewProps = {
  element: TextElement;
  layout: CurvedTextLayout;
  showGuide: boolean;
};

export function CurvedTextView({ element, layout, showGuide }: CurvedTextViewProps) {
  const pathId = `${element.id}-curve-path`;

  return (
    <svg
      aria-label={element.content}
      role="img"
      style={{
        display: 'block',
        width: layout.width,
        height: layout.height,
        overflow: 'visible',
        pointerEvents: 'none',
      }}
    >
      <defs>
        <path d={layout.path} id={pathId} />
      </defs>
      {showGuide ? (
        <path
          d={layout.path}
          fill="none"
          stroke="#8b5cf6"
          strokeDasharray="4 4"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      <text
        style={{
          fontFamily: element.fontFamily ?? CANVAS_BODY_FONT_FAMILY,
          fontSize: element.fontSize,
          fontWeight: element.fontWeight,
          letterSpacing: element.letterSpacing,
          textDecoration: resolveTextDecoration(element.underline, element.strikethrough),
        }}
        fill={getFallbackSolidColor(element.color)}
      >
        <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
          {element.content}
        </textPath>
      </text>
    </svg>
  );
}
