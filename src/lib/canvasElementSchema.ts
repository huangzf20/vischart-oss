/**
 * Zod schemas for Canvas runtime types (elements, chart data, slide background).
 * Kept separate from canvasModel to avoid Zod coupling in the client model module.
 * Author: Mike
 */
import { z } from 'zod';
import { CHART_KINDS } from './chartTypes';
import type {
  CanvasElement,
  ChartData,
  ShapeElement,
  ShapeKind,
  SlideBackground,
} from './canvasModel';

export const SHAPE_KINDS = [
  'arc',
  'arch',
  'arrow',
  'arrowDouble',
  'blockArrow',
  'bookmark',
  'burst8',
  'burst12',
  'chevron',
  'circle',
  'cloud',
  'cross',
  'curve',
  'diamond',
  'flower',
  'gear',
  'heart',
  'hexagon',
  'line',
  'lineDashed',
  'parallelogram',
  'pentagon',
  'quarterCircle',
  'rect',
  'rectBottom',
  'rectTop',
  'rightTriangle',
  'ring',
  'scallop',
  'semicircle',
  'speechOval',
  'speechRect',
  'star',
  'star4',
  'trapezoid',
  'triangle',
  'triangleDown',
] as const satisfies readonly ShapeKind[];

const colorSchema = z.string().min(1).max(600);
const idSchema = z.string().min(1).max(64);

const canvasFrameFields = {
  id: idSchema,
  name: z.string().min(1).max(120),
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number(),
  layoutDetached: z.boolean().optional(),
  locked: z.boolean().optional(),
  semanticRole: z.string().max(80).optional(),
  sourceDslNodeId: z.string().max(120).optional(),
};

const chartSeriesSchema = z.object({
  name: z.string().min(1).max(120),
  data: z.array(z.number()),
  color: colorSchema.optional(),
  pattern: z.string().nullable().optional(),
  pointColors: z.array(z.string().nullable()).optional(),
  markPoints: z.array(z.boolean()).optional(),
});

export const chartDataSchema = z.object({
  xAxis: z.array(z.string()),
  series: z.array(chartSeriesSchema).min(1),
  rowColors: z.array(z.string().nullable()).optional(),
  rowPatterns: z.array(z.string().nullable()).optional(),
  edgeTargets: z.array(z.string()).optional(),
}) as z.ZodType<ChartData>;

/**
 * Advanced style bags (chartSettings, boxStyle, image adjustments…) are dozens of
 * numeric knobs that only the editor writes, so they pass through unvalidated as
 * a plain record. `LOOSE_*_KEYS` below name them, and the drift guard in
 * canvasElementSchema.test.ts checks every *other* field against canvasModel.
 *
 * Kept as `z.record` rather than `z.custom` on purpose: this schema is handed to
 * `generateObject`, and a custom type has no JSON Schema representation.
 */
const looseObjectSchema = z.record(z.string(), z.unknown());

/** Fields the schema deliberately does not type; excluded from the drift guard. */
export const LOOSE_CHART_KEYS = ['boxStyle', 'chartSettings', 'mapScope'] as const;
export const LOOSE_IMAGE_KEYS = ['adjustments', 'border', 'crop'] as const;

const backgroundFillSchema = z.object({
  kind: z.enum(['color', 'gradient']),
  value: z.string().min(1).max(600),
});

const backgroundImageSchema = z.object({
  src: z.string().min(1).max(4000),
  fit: z.enum(['contain', 'cover']).optional(),
  offsetX: z.number().optional(),
  offsetY: z.number().optional(),
  opacity: z.number().min(0).max(1).optional(),
  scale: z.number().optional(),
  vignette: z.number().optional(),
  adjustments: looseObjectSchema.optional(),
});

/** Static slide background only (fill and/or image src). */
export const slideBackgroundSchema = z.object({
  fill: backgroundFillSchema.optional(),
  image: backgroundImageSchema.optional(),
}) as z.ZodType<SlideBackground>;

const shapeTextSchema = z.object({
  align: z.enum(['center', 'left', 'right']),
  color: colorSchema,
  content: z.string(),
  fontFamily: z.string().min(1).max(120).optional(),
  fontSize: z.number().positive(),
  fontWeight: z.number().int().min(100).max(900),
  lineHeight: z.union([z.number(), z.string()]).optional(),
  verticalAlign: z.enum(['bottom', 'middle', 'top']),
});

const shapeFillImageSchema = z.object({
  src: z.string().min(1).max(4000),
  fit: z.enum(['contain', 'cover']).optional(),
  offsetX: z.number().optional(),
  offsetY: z.number().optional(),
  scale: z.number().optional(),
});

const textElementSchema = z.object({
  ...canvasFrameFields,
  type: z.literal('text'),
  content: z.string(),
  color: colorSchema,
  fontSize: z.number().positive().max(800),
  fontWeight: z.number().int().min(100).max(900),
  align: z.enum(['center', 'left', 'right']),
  backgroundColor: colorSchema.optional(),
  curveAmount: z.number().optional(),
  fontFamily: z.string().min(1).max(120).optional(),
  letterSpacing: z.union([z.number(), z.string()]).optional(),
  lineHeight: z.union([z.number(), z.string()]).optional(),
  role: z.enum(['body', 'caption', 'headline', 'stat', 'subheadline']).optional(),
  strikethrough: z.boolean().optional(),
  underline: z.boolean().optional(),
});

const chartElementSchema = z.object({
  ...canvasFrameFields,
  type: z.literal('chart'),
  chartType: z.enum(CHART_KINDS),
  title: z.string(),
  seriesLabel: z.string(),
  palette: z.array(colorSchema),
  data: chartDataSchema,
  boxStyle: looseObjectSchema.optional(),
  valueSeriesIndex: z.number().int().min(0).optional(),
  labelSeriesIndex: z.number().int().min(0).nullable().optional(),
  chartSettings: looseObjectSchema.optional(),
  mapScope: looseObjectSchema.optional(),
});

const imageElementSchema = z.object({
  ...canvasFrameFields,
  type: z.literal('image'),
  alt: z.string(),
  fit: z.enum(['contain', 'cover']),
  src: z.string().min(1).max(4000),
  adjustments: looseObjectSchema.optional(),
  border: looseObjectSchema.optional(),
  color: colorSchema.optional(),
  colorMap: z.record(z.string(), z.string()).optional(),
  crop: looseObjectSchema.optional(),
  opacity: z.number().min(0).max(1).optional(),
  vignette: z.number().optional(),
});

const shapeElementSchema = z.object({
  ...canvasFrameFields,
  type: z.literal('shape'),
  shapeKind: z.enum(SHAPE_KINDS),
  arrowHead: z.enum(['both', 'end', 'none', 'start']).optional(),
  fill: colorSchema.optional(),
  fillImage: shapeFillImageSchema.optional(),
  fillPattern: (
    z.string().nullable() as unknown as z.ZodType<NonNullable<ShapeElement['fillPattern']> | null>
  ).optional(),
  fillPatternColor: colorSchema.optional(),
  fillPatternScale: z.number().optional(),
  opacity: z.number().min(0).max(1).optional(),
  radius: z.number().min(0).optional(),
  shadow: z.enum(['none', 'soft', 'medium', 'strong']).optional(),
  stroke: colorSchema.optional(),
  strokeStyle: z.enum(['solid', 'dashed', 'dotted']).optional(),
  strokeWidth: z.number().min(0).optional(),
  text: shapeTextSchema.optional(),
});

const canvasElementUnionSchema = z.discriminatedUnion('type', [
  textElementSchema,
  chartElementSchema,
  imageElementSchema,
  shapeElementSchema,
]);

/**
 * Per-type branches, so an authoring schema can relax individual fields (see
 * `canvasDraftSchema`) without re-declaring the element shape.
 */
export const canvasElementSchemasByType = {
  text: textElementSchema,
  chart: chartElementSchema,
  image: imageElementSchema,
  shape: shapeElementSchema,
} as const;

/**
 * Un-cast inference. The exported schema is asserted to `z.ZodType<CanvasElement>`
 * for caller ergonomics, which on its own would hide drift — a new required field
 * on a Canvas element type would still compile. `canvasElementSchema.test.ts`
 * compares this type against canvasModel (bags excluded) so the build breaks
 * until the mirror is updated.
 */
export type CanvasElementSchemaOutput = z.infer<typeof canvasElementUnionSchema>;

export const canvasElementSchema = canvasElementUnionSchema as z.ZodType<CanvasElement>;

export {
  colorSchema as canvasColorSchema,
  idSchema as canvasIdSchema,
};
