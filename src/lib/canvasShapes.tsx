import type { PathShapeKind, ShapeKind } from './canvasModel';
import { isLineLikeShape } from './canvasModel';

/**
 * Shared SVG shape library.
 *
 * Every path-based shape is described by a builder that returns an SVG path
 * string in the element's own pixel space (0..width, 0..height). The same
 * builders back the on-canvas renderer, the tool picker preview and the PNG
 * export so the geometry stays in a single source of truth.
 *
 * @author Mike
 */

export type ShapePathBuilder = (
  width: number,
  height: number,
  inset?: number,
  cornerRadius?: number,
) => string;

/** Stroke line style for shape borders (SVG stroke / canvas lineDash / CSS border). */
export type ShapeStrokeStyle = 'solid' | 'dashed' | 'dotted';

export const SHAPE_STROKE_STYLE_OPTIONS: {
  label: string;
  value: ShapeStrokeStyle;
}[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
];

/**
 * Prefer explicit `strokeStyle`; legacy `lineDashed` shapes without a field
 * still resolve to dashed so old documents keep their look.
 */
export function resolveShapeStrokeStyle(source: {
  shapeKind: ShapeKind;
  strokeStyle?: ShapeStrokeStyle;
}): ShapeStrokeStyle {
  if (
    source.strokeStyle === 'solid' ||
    source.strokeStyle === 'dashed' ||
    source.strokeStyle === 'dotted'
  ) {
    return source.strokeStyle;
  }
  return source.shapeKind === 'lineDashed' ? 'dashed' : 'solid';
}

/** Canvas `setLineDash` pattern; `null` means a solid stroke. */
export function shapeStrokeDashPattern(
  style: ShapeStrokeStyle,
  strokeWidth: number,
): number[] | null {
  if (style === 'solid') {
    return null;
  }
  if (style === 'dashed') {
    return [Math.max(6, strokeWidth * 2), Math.max(4, strokeWidth * 1.4)];
  }
  return [Math.max(1, strokeWidth * 0.35), Math.max(strokeWidth * 1.8, 4)];
}

/** SVG `strokeDasharray` string; `undefined` means solid. */
export function shapeStrokeDasharrayCss(
  style: ShapeStrokeStyle,
  strokeWidth: number,
): string | undefined {
  const pattern = shapeStrokeDashPattern(style, strokeWidth);
  return pattern ? pattern.join(' ') : undefined;
}

const r = (value: number) => Math.round(value * 100) / 100;

/**
 * Arrow heads are drawn as explicit geometry (not an SVG `<marker>`) so the
 * live canvas, the tool-picker glyph and the PNG export all place the tip at
 * exactly the same point. Marker coordinate systems depend on `markerUnits`
 * and the presence of a `viewBox`, which made the tip drift past the shaft.
 */
export type ArrowDirection = 'left' | 'right';

/** Tip-to-back length of the head for a given stroke width. */
export function arrowHeadSize(strokeWidth: number): number {
  return Math.max(14, strokeWidth * 5);
}

const ARROW_HALF_HEIGHT_RATIO = 0.5;
const ARROW_CORNER_RATIO = 0.18;
/** How far back along each edge the rounded nose starts. */
const ARROW_TIP_CUT_RATIO = 0.26;
/** Shaft overlap into the head, as a fraction of head length. */
const ARROW_SHAFT_OVERLAP_RATIO = 0.6;

/**
 * Solid arrow head with a rounded nose and rounded back corners, extending
 * `size` away from (`tipX`, `tipY`) opposite to `direction`.
 *
 * The nose is a quadratic whose control point is the notional sharp apex, so
 * the apex is pushed past `tipX` by half the nose depth to keep the rounded
 * nose itself landing on `tipX`.
 */
export function buildArrowHeadPath(
  tipX: number,
  tipY: number,
  direction: ArrowDirection,
  size: number,
): string {
  const sign = direction === 'right' ? -1 : 1;
  const half = size * ARROW_HALF_HEIGHT_RATIO;
  const corner = size * ARROW_CORNER_RATIO;
  const noseDepth = ARROW_TIP_CUT_RATIO * size;

  const apexX = tipX - sign * (noseDepth / 2);
  const backX = apexX + sign * size;
  const cornerX = backX - sign * corner;
  const noseX = apexX + sign * noseDepth;
  const noseHalf = half * ARROW_TIP_CUT_RATIO;

  return [
    `M${r(noseX)},${r(tipY - noseHalf)}`,
    `Q${r(apexX)},${r(tipY)} ${r(noseX)},${r(tipY + noseHalf)}`,
    `L${r(cornerX)},${r(tipY + half)}`,
    `Q${r(backX)},${r(tipY + half)} ${r(backX)},${r(tipY + half - corner)}`,
    `L${r(backX)},${r(tipY - half + corner)}`,
    `Q${r(backX)},${r(tipY - half)} ${r(cornerX)},${r(tipY - half)}`,
    'Z',
  ].join(' ');
}

/**
 * Shaft endpoints pulled back into any head so no stroke shows past the tip.
 * The head still covers the shortened end, so there is no visible seam.
 */
export function arrowShaftEnds(
  startX: number,
  endX: number,
  size: number,
  heads: { start: boolean; end: boolean },
): { startX: number; endX: number } {
  const pull = size * ARROW_SHAFT_OVERLAP_RATIO;
  return {
    startX: heads.start ? startX + pull : startX,
    endX: heads.end ? endX - pull : endX,
  };
}

type PolygonPoint = [number, number];

function pointToward(from: PolygonPoint, toward: PolygonPoint, distance: number): PolygonPoint {
  const dx = toward[0] - from[0];
  const dy = toward[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return from;
  }
  const ratio = distance / length;
  return [from[0] + dx * ratio, from[1] + dy * ratio];
}

/** Build a closed polygon path, optionally rounding each vertex. */
function polygon(points: PolygonPoint[], cornerRadius = 0): string {
  if (cornerRadius <= 0) {
    return (
      points
        .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${r(x)},${r(y)}`)
        .join(' ') + ' Z'
    );
  }

  const corners = points.map((point, index) => {
    const previous = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    const previousLength = Math.hypot(previous[0] - point[0], previous[1] - point[1]);
    const nextLength = Math.hypot(next[0] - point[0], next[1] - point[1]);
    const offset = Math.min(cornerRadius, previousLength / 2, nextLength / 2);
    return {
      control: point,
      end: pointToward(point, next, offset),
      start: pointToward(point, previous, offset),
    };
  });

  return (
    corners
      .map(({ control, end, start }, index) => {
        const move =
          index === 0
            ? `M${r(start[0])},${r(start[1])}`
            : `L${r(start[0])},${r(start[1])}`;
        return `${move} Q${r(control[0])},${r(control[1])} ${r(end[0])},${r(end[1])}`;
      })
      .join(' ') + ' Z'
  );
}

/** Star burst with `points` spikes, first spike pointing up. */
function starBurst(
  width: number,
  height: number,
  inset: number,
  points: number,
  innerRatio: number,
  cornerRadius = 0,
): string {
  const cx = width / 2;
  const cy = height / 2;
  const ox = width / 2 - inset;
  const oy = height / 2 - inset;
  const vertices: Array<[number, number]> = [];
  for (let k = 0; k < points * 2; k += 1) {
    const angle = -Math.PI / 2 + (k * Math.PI) / points;
    const rx = k % 2 === 0 ? ox : ox * innerRatio;
    const ry = k % 2 === 0 ? oy : oy * innerRatio;
    vertices.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
  }
  return polygon(vertices, cornerRadius);
}

/** Regular polygon inscribed in the inset box, first vertex pointing up. */
function regularPolygon(
  width: number,
  height: number,
  inset: number,
  sides: number,
  cornerRadius = 0,
): string {
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2 - inset;
  const ry = height / 2 - inset;
  const points: Array<[number, number]> = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
    points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
  }
  return polygon(points, cornerRadius);
}

export const shapePathBuilders: Record<PathShapeKind, ShapePathBuilder> = {
  triangle: (w, h, i = 0, cornerRadius = 0) =>
    polygon([[w / 2, i], [w - i, h - i], [i, h - i]], cornerRadius),

  triangleDown: (w, h, i = 0, cornerRadius = 0) =>
    polygon([[i, i], [w - i, i], [w / 2, h - i]], cornerRadius),

  diamond: (w, h, i = 0, cornerRadius = 0) =>
    polygon(
      [[w / 2, i], [w - i, h / 2], [w / 2, h - i], [i, h / 2]],
      cornerRadius,
    ),

  pentagon: (w, h, i = 0, cornerRadius = 0) =>
    regularPolygon(w, h, i, 5, cornerRadius),

  hexagon: (w, h, i = 0, cornerRadius = 0) =>
    polygon(
      [
        [i, h / 2],
        [w * 0.27, i],
        [w * 0.73, i],
        [w - i, h / 2],
        [w * 0.73, h - i],
        [w * 0.27, h - i],
      ],
      cornerRadius,
    ),

  star: (w, h, i = 0, cornerRadius = 0) => {
    const cx = w / 2;
    const cy = h / 2;
    const outerX = w / 2 - i;
    const outerY = h / 2 - i;
    const innerRatio = 0.42;
    const points: Array<[number, number]> = [];
    for (let k = 0; k < 10; k += 1) {
      const angle = -Math.PI / 2 + (k * Math.PI) / 5;
      const rx = k % 2 === 0 ? outerX : outerX * innerRatio;
      const ry = k % 2 === 0 ? outerY : outerY * innerRatio;
      points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
    }
    return polygon(points, cornerRadius);
  },

  /** Classic 4-point star (✦ / PowerPoint-style), tips at N/E/S/W. */
  star4: (w, h, i = 0, cornerRadius = 0) =>
    starBurst(w, h, i, 4, 0.45, cornerRadius),

  cross: (w, h, i = 0, cornerRadius = 0) => {
    const tx = (w - 2 * i) / 3;
    const ty = (h - 2 * i) / 3;
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    return polygon(
      [
        [left + tx, top],
        [right - tx, top],
        [right - tx, top + ty],
        [right, top + ty],
        [right, bottom - ty],
        [right - tx, bottom - ty],
        [right - tx, bottom],
        [left + tx, bottom],
        [left + tx, bottom - ty],
        [left, bottom - ty],
        [left, top + ty],
        [left + tx, top + ty],
      ],
      cornerRadius,
    );
  },

  parallelogram: (w, h, i = 0, cornerRadius = 0) =>
    polygon(
      [[w * 0.28, i], [w - i, i], [w * 0.72, h - i], [i, h - i]],
      cornerRadius,
    ),

  trapezoid: (w, h, i = 0, cornerRadius = 0) =>
    polygon(
      [[w * 0.26, i], [w * 0.74, i], [w - i, h - i], [i, h - i]],
      cornerRadius,
    ),

  rightTriangle: (w, h, i = 0, cornerRadius = 0) =>
    polygon([[i, i], [i, h - i], [w - i, h - i]], cornerRadius),

  /** Rectangle with only the top-left and top-right corners rounded. */
  rectTop: (w, h, i = 0, cornerRadius = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    const rad = Math.min(
      Math.max(0, cornerRadius),
      (right - left) / 2,
      bottom - top,
    );
    if (rad <= 0) {
      return `M${r(left)},${r(top)} L${r(right)},${r(top)} L${r(right)},${r(bottom)} L${r(left)},${r(bottom)} Z`;
    }
    return [
      `M${r(left + rad)},${r(top)}`,
      `L${r(right - rad)},${r(top)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(right)},${r(top + rad)}`,
      `L${r(right)},${r(bottom)}`,
      `L${r(left)},${r(bottom)}`,
      `L${r(left)},${r(top + rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(left + rad)},${r(top)}`,
      'Z',
    ].join(' ');
  },

  /** Rectangle with only the bottom-left and bottom-right corners rounded. */
  rectBottom: (w, h, i = 0, cornerRadius = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    const rad = Math.min(
      Math.max(0, cornerRadius),
      (right - left) / 2,
      bottom - top,
    );
    if (rad <= 0) {
      return `M${r(left)},${r(top)} L${r(right)},${r(top)} L${r(right)},${r(bottom)} L${r(left)},${r(bottom)} Z`;
    }
    return [
      `M${r(left)},${r(top)}`,
      `L${r(right)},${r(top)}`,
      `L${r(right)},${r(bottom - rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(right - rad)},${r(bottom)}`,
      `L${r(left + rad)},${r(bottom)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(left)},${r(bottom - rad)}`,
      'Z',
    ].join(' ');
  },

  chevron: (w, h, i = 0, cornerRadius = 0) =>
    polygon(
      [
        [i, i],
        [w * 0.6, i],
        [w - i, h / 2],
        [w * 0.6, h - i],
        [i, h - i],
        [w * 0.35, h / 2],
      ],
      cornerRadius,
    ),

  semicircle: (w, h, i = 0) => {
    const rx = (w - 2 * i) / 2;
    const ry = h - 2 * i;
    return `M${r(i)},${r(h - i)} A${r(rx)},${r(ry)} 0 0 1 ${r(w - i)},${r(h - i)} Z`;
  },

  quarterCircle: (w, h, i = 0) =>
    `M${r(i)},${r(h - i)} L${r(i)},${r(i)} A${r(w - 2 * i)},${r(h - 2 * i)} 0 0 1 ${r(w - i)},${r(h - i)} Z`,

  arch: (w, h, i = 0) => {
    const rad = Math.min((w - 2 * i) / 2, h - 2 * i);
    return [
      `M${r(i)},${r(h - i)}`,
      `L${r(i)},${r(i + rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(i + rad)},${r(i)}`,
      `L${r(w - i - rad)},${r(i)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(w - i)},${r(i + rad)}`,
      `L${r(w - i)},${r(h - i)}`,
      'Z',
    ].join(' ');
  },

  ring: (w, h, i = 0) => {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2 - i;
    const ry = h / 2 - i;
    const irx = rx * 0.52;
    const iry = ry * 0.52;
    const outer = `M${r(cx - rx)},${r(cy)} A${r(rx)},${r(ry)} 0 1 0 ${r(cx + rx)},${r(cy)} A${r(rx)},${r(ry)} 0 1 0 ${r(cx - rx)},${r(cy)} Z`;
    const inner = `M${r(cx - irx)},${r(cy)} A${r(irx)},${r(iry)} 0 1 1 ${r(cx + irx)},${r(cy)} A${r(irx)},${r(iry)} 0 1 1 ${r(cx - irx)},${r(cy)} Z`;
    return `${outer} ${inner}`;
  },

  burst8: (w, h, i = 0) => starBurst(w, h, i, 8, 0.58),

  burst12: (w, h, i = 0) => starBurst(w, h, i, 12, 0.78),

  scallop: (w, h, i = 0) => {
    const cx = w / 2;
    const cy = h / 2;
    const ox = w / 2 - i;
    const oy = h / 2 - i;
    const bumps = 10;
    const amp = 0.07;
    const steps = 144;
    const points: Array<[number, number]> = [];
    for (let k = 0; k < steps; k += 1) {
      const t = (k / steps) * 2 * Math.PI - Math.PI / 2;
      const rr = 1 - amp + amp * Math.cos(bumps * t);
      points.push([cx + ox * rr * Math.cos(t), cy + oy * rr * Math.sin(t)]);
    }
    return polygon(points);
  },

  heart: (w, h, i = 0) => {
    const fx = (t: number) => i + t * (w - 2 * i);
    const fy = (t: number) => i + t * (h - 2 * i);
    return [
      `M${r(fx(0.5))},${r(fy(0.92))}`,
      `C${r(fx(0.2))},${r(fy(0.66))} ${r(fx(0.03))},${r(fy(0.5))} ${r(fx(0.03))},${r(fy(0.31))}`,
      `C${r(fx(0.03))},${r(fy(0.16))} ${r(fx(0.15))},${r(fy(0.06))} ${r(fx(0.27))},${r(fy(0.06))}`,
      `C${r(fx(0.38))},${r(fy(0.06))} ${r(fx(0.46))},${r(fy(0.14))} ${r(fx(0.5))},${r(fy(0.24))}`,
      `C${r(fx(0.54))},${r(fy(0.14))} ${r(fx(0.62))},${r(fy(0.06))} ${r(fx(0.73))},${r(fy(0.06))}`,
      `C${r(fx(0.85))},${r(fy(0.06))} ${r(fx(0.97))},${r(fy(0.16))} ${r(fx(0.97))},${r(fy(0.31))}`,
      `C${r(fx(0.97))},${r(fy(0.5))} ${r(fx(0.8))},${r(fy(0.66))} ${r(fx(0.5))},${r(fy(0.92))}`,
      'Z',
    ].join(' ');
  },

  bookmark: (w, h, i = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    const rad = Math.min((w - 2 * i) * 0.14, (h - 2 * i) * 0.14);
    const notch = (h - 2 * i) * 0.2;
    return [
      `M${r(left)},${r(top + rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(left + rad)},${r(top)}`,
      `L${r(right - rad)},${r(top)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(right)},${r(top + rad)}`,
      `L${r(right)},${r(bottom)}`,
      `L${r((left + right) / 2)},${r(bottom - notch)}`,
      `L${r(left)},${r(bottom)}`,
      'Z',
    ].join(' ');
  },

  speechRect: (w, h, i = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const body = i + (h - 2 * i) * 0.76;
    const rad = Math.min((w - 2 * i) * 0.16, (body - top) * 0.28);
    const span = w - 2 * i;
    const tailRight = left + span * 0.4;
    const tailLeft = left + span * 0.22;
    const tailTip = left + span * 0.12;
    return [
      `M${r(left + rad)},${r(top)}`,
      `L${r(right - rad)},${r(top)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(right)},${r(top + rad)}`,
      `L${r(right)},${r(body - rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(right - rad)},${r(body)}`,
      `L${r(tailRight)},${r(body)}`,
      `L${r(tailTip)},${r(h - i)}`,
      `L${r(tailLeft)},${r(body)}`,
      `L${r(left + rad)},${r(body)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(left)},${r(body - rad)}`,
      `L${r(left)},${r(top + rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(left + rad)},${r(top)}`,
      'Z',
    ].join(' ');
  },

  speechOval: (w, h, i = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const body = i + (h - 2 * i) * 0.74;
    // Keep the corner radius under the tail's left root (0.26 of the span),
    // otherwise the root lands outside the bottom arc and leaves a hairline
    // sliver poking through the outline.
    const rad = Math.min((w - 2 * i) * 0.24, (body - top) * 0.5);
    const span = w - 2 * i;
    const tip = left + span * 0.32;
    return [
      `M${r(left + rad)},${r(top)}`,
      `L${r(right - rad)},${r(top)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(right)},${r(top + rad)}`,
      `L${r(right)},${r(body - rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(right - rad)},${r(body)}`,
      `L${r(left + span * 0.44)},${r(body)}`,
      `Q${r(left + span * 0.4)},${r(body + (h - i - body) * 0.55)} ${r(tip)},${r(h - i)}`,
      `Q${r(left + span * 0.34)},${r(body + (h - i - body) * 0.45)} ${r(left + span * 0.26)},${r(body)}`,
      `L${r(left + rad)},${r(body)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(left)},${r(body - rad)}`,
      `L${r(left)},${r(top + rad)}`,
      `A${r(rad)},${r(rad)} 0 0 1 ${r(left + rad)},${r(top)}`,
      'Z',
    ].join(' ');
  },

  gear: (w, h, i = 0) => {
    const cx = w / 2;
    const cy = h / 2;
    const ox = w / 2 - i;
    const oy = h / 2 - i;
    const teeth = 10;
    const root = 0.78;
    const step = (2 * Math.PI) / teeth;
    const points: Array<[number, number]> = [];
    const at = (angle: number, rr: number) => {
      points.push([cx + ox * rr * Math.cos(angle), cy + oy * rr * Math.sin(angle)]);
    };
    for (let k = 0; k < teeth; k += 1) {
      const base = -Math.PI / 2 + k * step;
      at(base + step * 0.06, root);
      at(base + step * 0.18, 1);
      at(base + step * 0.42, 1);
      at(base + step * 0.54, root);
    }
    const outer = `${polygon(points)}`;
    const hrx = ox * 0.46;
    const hry = oy * 0.46;
    const hole = `M${r(cx - hrx)},${r(cy)} A${r(hrx)},${r(hry)} 0 1 1 ${r(cx + hrx)},${r(cy)} A${r(hrx)},${r(hry)} 0 1 1 ${r(cx - hrx)},${r(cy)} Z`;
    return `${outer} ${hole}`;
  },

  flower: (w, h, i = 0) => {
    const cx = w / 2;
    const cy = h / 2;
    const ox = w / 2 - i;
    const oy = h / 2 - i;
    const petals = 6;
    const step = (2 * Math.PI) / petals;
    const half = step / 2;
    const valley = 0.32;
    const reach = 1.16;
    const P = (angle: number, rr: number): [number, number] => [
      cx + ox * rr * Math.cos(angle),
      cy + oy * rr * Math.sin(angle),
    ];
    const start = P(-Math.PI / 2 - half, valley);
    let outer = `M${r(start[0])},${r(start[1])}`;
    for (let n = 0; n < petals; n += 1) {
      const c = -Math.PI / 2 + n * step;
      const c1 = P(c - half * 0.72, reach);
      const c2 = P(c + half * 0.72, reach);
      const end = P(c + half, valley);
      outer += ` C${r(c1[0])},${r(c1[1])} ${r(c2[0])},${r(c2[1])} ${r(end[0])},${r(end[1])}`;
    }
    outer += ' Z';
    const hrx = ox * 0.17;
    const hry = oy * 0.17;
    const hole = `M${r(cx - hrx)},${r(cy)} A${r(hrx)},${r(hry)} 0 1 1 ${r(cx + hrx)},${r(cy)} A${r(hrx)},${r(hry)} 0 1 1 ${r(cx - hrx)},${r(cy)} Z`;
    return `${outer} ${hole}`;
  },

  arrowDouble: (w, h, i = 0, cornerRadius = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    const cy = h / 2;
    const head = (w - 2 * i) * 0.24;
    const shaft = (h - 2 * i) * 0.2;
    return polygon(
      [
        [left, cy],
        [left + head, top],
        [left + head, cy - shaft],
        [right - head, cy - shaft],
        [right - head, top],
        [right, cy],
        [right - head, bottom],
        [right - head, cy + shaft],
        [left + head, cy + shaft],
        [left + head, bottom],
      ],
      cornerRadius,
    );
  },

  /** Flat-backed solid block arrow (shaft + taller head), pointing right. */
  blockArrow: (w, h, i = 0, cornerRadius = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    const cy = h / 2;
    const span = bottom - top;
    const head = (w - 2 * i) * 0.36;
    const shaftHalf = span * 0.22;
    return polygon(
      [
        [left, cy - shaftHalf],
        [right - head, cy - shaftHalf],
        [right - head, top],
        [right, cy],
        [right - head, bottom],
        [right - head, cy + shaftHalf],
        [left, cy + shaftHalf],
      ],
      cornerRadius,
    );
  },

  cloud: (w, h, i = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    const bw = right - left;
    const bh = bottom - top;
    // Flat-bottom cloud: three top bumps + side lobes, straight base.
    return [
      `M${r(left + bw * 0.12)},${r(bottom)}`,
      `C${r(left - bw * 0.02)},${r(bottom)} ${r(left - bw * 0.04)},${r(top + bh * 0.55)} ${r(left + bw * 0.12)},${r(top + bh * 0.48)}`,
      `C${r(left + bw * 0.1)},${r(top + bh * 0.22)} ${r(left + bw * 0.26)},${r(top)} ${r(left + bw * 0.4)},${r(top + bh * 0.14)}`,
      `C${r(left + bw * 0.5)},${r(top - bh * 0.04)} ${r(left + bw * 0.66)},${r(top + bh * 0.02)} ${r(left + bw * 0.7)},${r(top + bh * 0.2)}`,
      `C${r(left + bw * 0.86)},${r(top + bh * 0.12)} ${r(right + bw * 0.04)},${r(top + bh * 0.3)} ${r(right - bw * 0.02)},${r(top + bh * 0.5)}`,
      `C${r(right + bw * 0.06)},${r(top + bh * 0.62)} ${r(right + bw * 0.02)},${r(bottom)} ${r(right - bw * 0.12)},${r(bottom)}`,
      'Z',
    ].join(' ');
  },
};

/** Open stroke paths (no close) for arc / S-curve line-likes. */
export const strokePathBuilders: Record<'arc' | 'curve', ShapePathBuilder> = {
  arc: (w, h, i = 0) => {
    const left = i;
    const right = w - i;
    const bottom = h - i;
    const rx = (right - left) / 2;
    const ry = Math.max(1, bottom - i);
    return `M${r(left)},${r(bottom)} A${r(rx)},${r(ry)} 0 0 1 ${r(right)},${r(bottom)}`;
  },

  curve: (w, h, i = 0) => {
    const left = i;
    const right = w - i;
    const top = i;
    const bottom = h - i;
    const mid = top + (bottom - top) * 0.5;
    const high = top + (bottom - top) * 0.12;
    const low = top + (bottom - top) * 0.88;
    const x = (t: number) => left + (right - left) * t;
    // Six cubic segments → three full S waves across the width.
    return [
      `M${r(left)},${r(mid)}`,
      `C${r(x(1 / 18))},${r(high)} ${r(x(2 / 18))},${r(high)} ${r(x(3 / 18))},${r(mid)}`,
      `C${r(x(4 / 18))},${r(low)} ${r(x(5 / 18))},${r(low)} ${r(x(6 / 18))},${r(mid)}`,
      `C${r(x(7 / 18))},${r(high)} ${r(x(8 / 18))},${r(high)} ${r(x(9 / 18))},${r(mid)}`,
      `C${r(x(10 / 18))},${r(low)} ${r(x(11 / 18))},${r(low)} ${r(x(12 / 18))},${r(mid)}`,
      `C${r(x(13 / 18))},${r(high)} ${r(x(14 / 18))},${r(high)} ${r(x(15 / 18))},${r(mid)}`,
      `C${r(x(16 / 18))},${r(low)} ${r(x(17 / 18))},${r(low)} ${r(right)},${r(mid)}`,
    ].join(' ');
  },
};

/** Path-based shapes that must fill with the even-odd rule (have a hole). */
export const evenOddShapeKinds: ReadonlySet<PathShapeKind> = new Set<PathShapeKind>([
  'ring',
  'gear',
  'flower',
]);

export function isPathShape(kind: ShapeKind): kind is PathShapeKind {
  return kind in shapePathBuilders;
}

const CORNER_RADIUS_SHAPE_KINDS: ReadonlySet<ShapeKind> = new Set([
  'rect',
  'rectBottom',
  'rectTop',
  'triangle',
  'triangleDown',
  'diamond',
  'pentagon',
  'hexagon',
  'star',
  'star4',
  'cross',
  'parallelogram',
  'trapezoid',
  'rightTriangle',
  'chevron',
  'blockArrow',
  'arrowDouble',
]);

export function shapeSupportsCornerRadius(kind: ShapeKind): boolean {
  return CORNER_RADIUS_SHAPE_KINDS.has(kind);
}

export const shapeLabels: Record<ShapeKind, string> = {
  rect: 'Rectangle',
  rectBottom: 'Rounded Bottom',
  rectTop: 'Rounded Top',
  circle: 'Circle',
  triangle: 'Triangle',
  triangleDown: 'Triangle Down',
  diamond: 'Diamond',
  pentagon: 'Pentagon',
  hexagon: 'Hexagon',
  star: 'Star',
  star4: '4-Point Star',
  cross: 'Cross',
  parallelogram: 'Parallelogram',
  trapezoid: 'Trapezoid',
  rightTriangle: 'Right Triangle',
  chevron: 'Chevron',
  semicircle: 'Semicircle',
  quarterCircle: 'Quarter Circle',
  arch: 'Arch',
  ring: 'Ring',
  burst8: '8-Point Burst',
  burst12: '12-Point Burst',
  scallop: 'Scallop',
  heart: 'Heart',
  bookmark: 'Bookmark',
  speechRect: 'Speech Bubble',
  speechOval: 'Speech Oval',
  gear: 'Gear',
  flower: 'Flower',
  arrowDouble: 'Double Arrow',
  blockArrow: 'Block Arrow',
  cloud: 'Cloud',
  line: 'Line',
  lineDashed: 'Dashed Line',
  arrow: 'Arrow',
  arc: 'Arc',
  curve: 'Curve',
};

type ShapeGlyphProps = {
  shapeKind: ShapeKind;
  size?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
};

/**
 * Small standalone preview of a shape, used inside the tool picker so users can
 * see the actual geometry instead of a generic icon.
 */
export function ShapeGlyph({
  shapeKind,
  size = 40,
  fill = '#dbe7ff',
  stroke = '#4285f4',
  strokeWidth = 2,
  radius = 8,
}: ShapeGlyphProps) {
  const pad = strokeWidth / 2 + 1;
  const common = {
    fill,
    stroke,
    strokeWidth,
    strokeLinejoin: 'round' as const,
  };

  let content: React.ReactNode;

  if (isLineLikeShape(shapeKind)) {
    const y = size / 2;
    const strokePad = pad + 1;
    if (shapeKind === 'arc' || shapeKind === 'curve') {
      content = (
        <path
          d={strokePathBuilders[shapeKind](size, size, strokePad)}
          fill="none"
          stroke={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={strokeWidth}
        />
      );
    } else {
      const isArrow = shapeKind === 'arrow';
      const tipX = size - strokePad;
      const headSize = isArrow ? arrowHeadSize(strokeWidth) : 0;
      const shaft = arrowShaftEnds(strokePad, tipX, headSize, {
        start: false,
        end: isArrow,
      });
      content = (
        <>
          <line
            stroke={stroke}
            strokeDasharray={shapeKind === 'lineDashed' ? '6 5' : undefined}
            strokeLinecap={isArrow ? 'butt' : 'round'}
            strokeWidth={strokeWidth}
            x1={shaft.startX}
            x2={shaft.endX}
            y1={y}
            y2={y}
          />
          {isArrow ? (
            <path d={buildArrowHeadPath(tipX, y, 'right', headSize)} fill={stroke} />
          ) : null}
        </>
      );
    }
  } else if (shapeKind === 'rect') {
    const box = size - pad * 2;
    content = (
      <rect
        {...common}
        height={box}
        rx={Math.min(radius, box * 0.28)}
        width={box}
        x={pad}
        y={pad}
      />
    );
  } else if (shapeKind === 'circle') {
    content = <ellipse {...common} cx={size / 2} cy={size / 2} rx={size / 2 - pad} ry={size / 2 - pad} />;
  } else {
    const build = shapePathBuilders[shapeKind];
    const glyphRadius =
      shapeKind === 'rectTop' || shapeKind === 'rectBottom'
        ? Math.min(radius, (size - pad * 2) * 0.28)
        : 0;
    content = (
      <path
        {...common}
        d={build(size, size, pad, glyphRadius)}
        fillRule={evenOddShapeKinds.has(shapeKind) ? 'evenodd' : 'nonzero'}
      />
    );
  }

  return (
    <svg
      aria-hidden="true"
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      {content}
    </svg>
  );
}
