/**
 * Authoring-time CanvasDraft: what the vision model returns for one page.
 * Compile bakes assets and stamps slide/document fields.
 * Author: Mike
 */
import { z } from 'zod';
import {
  canvasColorSchema,
  canvasElementSchemasByType,
  canvasIdSchema,
} from '../canvasElementSchema';
import {
  DEFAULT_CHART_PALETTE,
  isLineLikeShape,
  type CanvasElement,
  type ChartElement,
  type ImageElement,
  type ShapeElement,
  type TextElement,
} from '../canvasModel';
import { describeFramesOutsideArtboard } from './frameBounds';

export const DRAFT_ASSET_SRC_PREFIX = 'asset:';

/** Concurrent paid image/svg calls must finish inside the request budget. */
export const MAX_CANVAS_DRAFT_ASSETS = 8;

const DRAFT_ASSET_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/;

const draftAssetIdSchema = z
  .string()
  .regex(DRAFT_ASSET_ID_PATTERN, 'Asset ids must be alphanumeric, dash or underscore');

export const draftAssetSrcSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^asset:[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/, 'Expected asset:<id>');

export function isDraftAssetSrc(src: string): boolean {
  return src.startsWith(DRAFT_ASSET_SRC_PREFIX);
}

export function draftAssetIdFromSrc(src: string): string | null {
  if (!isDraftAssetSrc(src)) {
    return null;
  }
  const id = src.slice(DRAFT_ASSET_SRC_PREFIX.length);
  return id || null;
}

export function toDraftAssetSrc(assetId: string): string {
  return `${DRAFT_ASSET_SRC_PREFIX}${assetId}`;
}

export const CANVAS_DRAFT_ASSET_KINDS = ['icon', 'photo', 'illustration'] as const;
export type CanvasDraftAssetKind = (typeof CANVAS_DRAFT_ASSET_KINDS)[number];

const draftAssetTargetSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('element'),
    elementId: canvasIdSchema,
  }),
  z.object({
    kind: z.literal('background'),
  }),
]);

/** Iconify is searched with `query` first, then `queryFallbacks`, before we generate. */
export const MAX_ICON_QUERY_FALLBACKS = 9;

/**
 * One visual region the compiler must resolve.
 * `query` is for Iconify search; `prompt` drives AI image/svg generation.
 */
export const canvasDraftAssetSchema = z.object({
  id: draftAssetIdSchema,
  kind: z.enum(CANVAS_DRAFT_ASSET_KINDS),
  /** Short Iconify / semantic search string (icons). */
  query: z.string().min(1).max(80).optional(),
  /** Alternative Iconify keywords for the same concept, most similar first (icons). */
  queryFallbacks: z
    .array(z.string().min(1).max(80))
    .max(MAX_ICON_QUERY_FALLBACKS)
    .optional(),
  /** Generation prompt for photo / illustration / icon fallback. */
  prompt: z.string().min(4).max(600),
  target: draftAssetTargetSchema,
});

export type CanvasDraftAsset = z.infer<typeof canvasDraftAssetSchema>;

const draftBackgroundImageSchema = z.object({
  src: draftAssetSrcSchema,
  fit: z.enum(['contain', 'cover']).optional(),
  offsetX: z.number().optional(),
  offsetY: z.number().optional(),
  opacity: z.number().min(0).max(1).optional(),
  scale: z.number().optional(),
  vignette: z.number().optional(),
});

const draftSlideBackgroundSchema = z
  .object({
    fill: z
      .object({
        kind: z.enum(['color', 'gradient']),
        value: z.string().min(1).max(600),
      })
      .optional(),
    image: draftBackgroundImageSchema.optional(),
  })
  .optional();

const compilerFilledFrameFields = {
  name: z.string().min(1).max(120).optional(),
  rotation: z.number().optional(),
};

type WithOptionalFrameFields<T> = Omit<T, 'name' | 'rotation'> & {
  name?: string;
  rotation?: number;
};

export type CanvasDraftElement =
  | WithOptionalFrameFields<TextElement>
  | (Omit<WithOptionalFrameFields<ChartElement>, 'palette' | 'seriesLabel' | 'title'> & {
      palette?: string[];
      seriesLabel?: string;
      title?: string;
    })
  | (Omit<WithOptionalFrameFields<ImageElement>, 'alt'> & { alt?: string })
  | WithOptionalFrameFields<ShapeElement>;

const draftElementSchema = z.discriminatedUnion('type', [
  canvasElementSchemasByType.text.extend(compilerFilledFrameFields),
  canvasElementSchemasByType.chart.extend({
    ...compilerFilledFrameFields,
    palette: z.array(canvasColorSchema).optional(),
    title: z.string().optional(),
    seriesLabel: z.string().optional(),
  }),
  canvasElementSchemasByType.image.extend({
    ...compilerFilledFrameFields,
    alt: z.string().optional(),
  }),
  canvasElementSchemasByType.shape.extend(compilerFilledFrameFields),
]) as unknown as z.ZodType<CanvasDraftElement>;

export type CanvasDraft = {
  background?: z.infer<typeof draftSlideBackgroundSchema>;
  elements: CanvasDraftElement[];
  assets: CanvasDraftAsset[];
};

export type CanvasDraftArtboard = { width: number; height: number };

/**
 * Build a Zod schema that validates frames against a known artboard size.
 * Artboard pixels are never asked of the model — the compiler already knows them.
 */
export function buildCanvasDraftSchema(artboard: CanvasDraftArtboard) {
  return z
    .object({
      background: draftSlideBackgroundSchema,
      elements: z.array(draftElementSchema).min(1).max(60),
      assets: z.array(canvasDraftAssetSchema).max(MAX_CANVAS_DRAFT_ASSETS).default([]),
    })
    .superRefine((draft, ctx) => {
      for (const offender of describeFramesOutsideArtboard(draft.elements, artboard)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Element ${offender} is outside the ${artboard.width}x${artboard.height} canvas`,
          path: ['elements'],
        });
      }

      const elementIds = new Set<string>();
      for (const element of draft.elements) {
        if (elementIds.has(element.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate element id ${element.id}`,
          });
        }
        elementIds.add(element.id);

        if (element.type === 'image' && !draftAssetSrcSchema.safeParse(element.src).success) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Image ${element.id} src must be asset:<id>, not a free URL`,
          });
        }
      }

      const assetIds = new Set<string>();
      const referencedAssetIds = new Set<string>();

      const bgSrc = draft.background?.image?.src;
      if (bgSrc) {
        const assetId = draftAssetIdFromSrc(bgSrc);
        if (assetId) {
          referencedAssetIds.add(assetId);
        }
      }

      for (const element of draft.elements) {
        if (element.type !== 'image') {
          continue;
        }
        const assetId = draftAssetIdFromSrc(element.src);
        if (assetId) {
          referencedAssetIds.add(assetId);
        }
      }

      for (const asset of draft.assets) {
        if (assetIds.has(asset.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate asset id ${asset.id}`,
          });
        }
        assetIds.add(asset.id);

        if (asset.kind === 'icon' && !asset.query?.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Asset ${asset.id}: icon kind requires query for Iconify search`,
            path: ['assets'],
          });
        }

        if (asset.target.kind === 'background') {
          const expected = toDraftAssetSrc(asset.id);
          if (draft.background?.image?.src !== expected) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Asset ${asset.id} targets background but background.image.src is not ${expected}`,
            });
          }
          continue;
        }

        const targetElementId = asset.target.elementId;
        const element = draft.elements.find((entry) => entry.id === targetElementId);
        if (!element) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Asset ${asset.id} targets missing element ${targetElementId}`,
          });
          continue;
        }
        if (element.type !== 'image') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Asset ${asset.id} must target an image element`,
          });
          continue;
        }
        if (element.src !== toDraftAssetSrc(asset.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Asset ${asset.id} target element src must be ${toDraftAssetSrc(asset.id)}`,
          });
        }
      }

      for (const assetId of referencedAssetIds) {
        if (!assetIds.has(assetId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Slide references asset:${assetId} but assets[] has no matching id`,
          });
        }
      }
    });
}

/** Titleize a kebab-case id for the layers panel. */
function nameFromId(id: string): string {
  const words = id
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  return words.join(' ').slice(0, 120) || id.slice(0, 120);
}

/** Fills fields the draft schema lets the model omit. */
/**
 * Draft shapes often omit `strokeWidth`; the canvas renderer would otherwise
 * fall back to a 2px blue border the inspector reports as 0. Bake an explicit
 * width: lines stay visible, filled shapes only get a border when the model
 * asked for a stroke color.
 */
function defaultDraftShapeStrokeWidth(element: Pick<ShapeElement, 'shapeKind' | 'stroke'>): number {
  if (isLineLikeShape(element.shapeKind)) {
    return 2;
  }
  return element.stroke ? 2 : 0;
}

export function completeCanvasDraftElement(element: CanvasDraftElement): CanvasElement {
  const frame = {
    name: element.name ?? nameFromId(element.id),
    rotation: element.rotation ?? 0,
  };

  switch (element.type) {
    case 'chart':
      return {
        ...element,
        ...frame,
        palette: element.palette ?? [...DEFAULT_CHART_PALETTE],
        title: element.title ?? '',
        seriesLabel: element.seriesLabel ?? '',
      };
    case 'image':
      return { ...element, ...frame, alt: element.alt ?? '' };
    case 'shape':
      return {
        ...element,
        ...frame,
        strokeWidth: element.strokeWidth ?? defaultDraftShapeStrokeWidth(element),
      };
    default:
      return { ...element, ...frame };
  }
}
