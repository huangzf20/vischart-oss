import { describe, expect, it } from 'vitest';
import {
  canvasElementSchema,
  LOOSE_CHART_KEYS,
  LOOSE_IMAGE_KEYS,
  type CanvasElementSchemaOutput,
} from './canvasElementSchema';
import {
  createDefaultChartElement,
  createDefaultImageElement,
  createDefaultShapeElement,
  createDefaultTextElement,
  type CanvasElement,
  type ChartElement,
  type ImageElement,
  type ShapeElement,
  type TextElement,
} from './canvasModel';

/**
 * Compile-time drift guard against canvasModel. `tsc -b` covers `src`, so adding
 * a required field to a Canvas element type fails the build here until the Zod
 * mirror gains it. Style bags are excluded because they are deliberately typed as
 * loose records (see canvasElementSchema).
 *
 * Author: Mike
 */
type LooseChartKey = (typeof LOOSE_CHART_KEYS)[number];
type LooseImageKey = (typeof LOOSE_IMAGE_KEYS)[number];
type Schema<T extends CanvasElement['type']> = Extract<CanvasElementSchemaOutput, { type: T }>;

const textDrift: TextElement = {} as Schema<'text'>;
const shapeDrift: ShapeElement = {} as Schema<'shape'>;
const chartDrift: Omit<ChartElement, LooseChartKey | 'chartStyle'> = {} as Omit<
  Schema<'chart'>,
  LooseChartKey
>;
const imageDrift: Omit<ImageElement, LooseImageKey> = {} as Omit<Schema<'image'>, LooseImageKey>;
void textDrift;
void shapeDrift;
void chartDrift;
void imageDrift;

describe('canvasElementSchema', () => {
  it('accepts every default element the editor can create', () => {
    const frame = { x: 0, y: 0, width: 100, height: 80, rotation: 0 };
    const elements: CanvasElement[] = [
      createDefaultTextElement('text-1', frame),
      createDefaultChartElement('chart-1', frame),
      createDefaultImageElement('image-1', frame),
      createDefaultShapeElement('shape-1', 'rect', frame),
      createDefaultShapeElement('shape-2', 'rectTop', frame),
      createDefaultShapeElement('shape-3', 'rectBottom', frame),
    ];

    for (const element of elements) {
      expect(canvasElementSchema.safeParse(element).success).toBe(true);
    }
  });

  it('keeps advanced style bags instead of stripping them', () => {
    const chart = {
      ...createDefaultChartElement('chart-1', { x: 0, y: 0, width: 100, height: 80, rotation: 0 }),
      chartSettings: { showLegend: false },
    };

    const parsed = canvasElementSchema.parse(chart);
    expect(parsed).toMatchObject({ chartSettings: { showLegend: false } });
  });

  it('rejects an element whose frame fields are missing', () => {
    expect(canvasElementSchema.safeParse({ type: 'text', id: 'a' }).success).toBe(false);
  });
});
