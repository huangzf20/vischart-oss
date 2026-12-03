import { describe, expect, it } from 'vitest';
import {
  createDefaultCanvasDocument,
  createDefaultChartElement,
  createDefaultShapeElement,
  createDefaultShapeText,
  createDefaultTextElement,
} from './canvasModel';
import type { ResolvedBrand } from './brandModel';
import { applyBrandToDocument, applyBrandToElement } from './brandApply';

const brand: ResolvedBrand = {
  kind: 'custom',
  id: 'brand-1',
  name: 'Acme',
  guidelines: {},
  fonts: [
    {
      id: 'font-1',
      family: 'Acme Sans',
      value: '"Acme Sans", sans-serif',
      source: 'upload',
      faces: [
        {
          weight: 400,
          style: 'normal',
          bucket: 'brand-fonts',
          storagePath: 'user-1/brand-1/font-1/400-normal.woff2',
          mediaType: 'font/woff2',
          byteSize: 1024,
        },
      ],
    },
  ],
  defaultFont: null,
  brandColors: ['#112233', '#445566'],
  chartExtensionColors: ['#778899'],
  chartFonts: {},
  textColor: '#112233',
  shapeColor: '#445566',
  mapAreaColor: '#e8eef8',
  mapBorderColor: '#9aadc8',
};
brand.defaultFont = brand.fonts[0]!;

describe('applyBrandToElement', () => {
  it('applies the default font and text color to text', () => {
    expect(applyBrandToElement(createDefaultTextElement('text-1'), brand)).toMatchObject({
      color: '#112233',
      fontFamily: '"Acme Sans", sans-serif',
    });
  });

  it('uses fill for regular shapes and stroke for line-like shapes', () => {
    const rect = createDefaultShapeElement('rect-1', 'rect');
    rect.text = createDefaultShapeText();
    const appliedRect = applyBrandToElement(rect, brand);
    expect(appliedRect).toMatchObject({
      fill: '#445566',
      text: {
        color: '#112233',
        fontFamily: '"Acme Sans", sans-serif',
      },
    });
    expect(applyBrandToElement(createDefaultShapeElement('line-1', 'line'), brand)).toMatchObject({
      stroke: '#445566',
    });
  });

  it('applies ordered chart colors and font without replacing text colors', () => {
    const chart = createDefaultChartElement('chart-1');
    chart.chartSettings = {
      ...chart.chartSettings,
      titleStyle: { color: '#ffffff', fontFamily: 'Old Font' },
      valueLabelStyle: { color: '#000000', fontFamily: 'Old Font' },
    };
    const applied = applyBrandToElement(chart, brand);
    expect(applied).toMatchObject({
      palette: ['#112233', '#445566', '#778899'],
      chartSettings: {
        titleStyle: { color: '#ffffff', fontFamily: '"Acme Sans", sans-serif' },
        valueLabelStyle: { color: '#000000', fontFamily: '"Acme Sans", sans-serif' },
      },
    });
  });

  it('lets chartFonts override defaultFont per role', () => {
    const chart = createDefaultChartElement('chart-1');
    chart.chartSettings = {
      ...chart.chartSettings,
      titleStyle: { fontFamily: 'Old Title' },
      legendStyle: { fontFamily: 'Old Legend' },
      xAxisLabelStyle: { fontFamily: 'Old X' },
    };
    const applied = applyBrandToElement(chart, {
      ...brand,
      chartFonts: {
        title: '"Title Font", serif',
        xAxis: '"Axis Font", monospace',
      },
    });
    expect(applied).toMatchObject({
      chartSettings: {
        titleStyle: { fontFamily: '"Title Font", serif' },
        legendStyle: { fontFamily: '"Acme Sans", sans-serif' },
        xAxisLabelStyle: { fontFamily: '"Axis Font", monospace' },
        yAxisLabelStyle: { fontFamily: '"Acme Sans", sans-serif' },
        valueLabelStyle: { fontFamily: '"Acme Sans", sans-serif' },
      },
    });
  });

  it('applies only chartFonts when defaultFont is missing', () => {
    const chart = createDefaultChartElement('chart-1');
    chart.chartSettings = {
      ...chart.chartSettings,
      titleStyle: { fontFamily: 'Old Title' },
      legendStyle: { fontFamily: 'Old Legend' },
    };
    const applied = applyBrandToElement(chart, {
      ...brand,
      defaultFont: null,
      chartFonts: { title: '"Only Title", serif' },
    });
    expect(applied).toMatchObject({
      chartSettings: {
        titleStyle: { fontFamily: '"Only Title", serif' },
        legendStyle: { fontFamily: 'Old Legend' },
      },
    });
  });

  it('leaves chart text fonts unchanged when neither chartFonts nor defaultFont is set', () => {
    const chart = createDefaultChartElement('chart-1');
    chart.chartSettings = {
      ...chart.chartSettings,
      titleStyle: { fontFamily: 'Keep Me' },
    };
    const applied = applyBrandToElement(chart, {
      ...brand,
      defaultFont: null,
      chartFonts: {},
    });
    expect(applied).toMatchObject({
      chartSettings: {
        titleStyle: { fontFamily: 'Keep Me' },
      },
    });
  });

  it('applies the first brand color and its light tint to visual map scales', () => {
    for (const chartType of [
      'map',
      'heatmap',
      'calendarHeatmap',
      'verticalCalendarHeatmap',
    ] as const) {
      const chart = createDefaultChartElement(`chart-${chartType}`);
      chart.chartType = chartType;
      chart.chartSettings = {
        ...chart.chartSettings,
        visualMapMinColor: '#ffffff',
        visualMapMaxColor: '#000000',
      };

      expect(applyBrandToElement(chart, brand)).toMatchObject({
        chartSettings: {
          visualMapMinColor: '#e7e9eb',
          visualMapMaxColor: '#112233',
        },
      });
    }
  });

  it('applies map colors only to map chart kinds', () => {
    for (const chartType of ['map', 'mapScatter', 'mapLines', 'mapPie'] as const) {
      const chart = createDefaultChartElement(`chart-${chartType}`);
      chart.chartType = chartType;
      expect(applyBrandToElement(chart, brand)).toMatchObject({
        chartSettings: {
          mapAreaColor: '#e8eef8',
          mapBorderColor: '#9aadc8',
        },
      });
    }

    const bar = createDefaultChartElement('chart-bar');
    const appliedBar = applyBrandToElement(bar, brand);
    if (appliedBar.type !== 'chart') {
      throw new Error('Expected a chart element.');
    }
    if (!appliedBar.chartSettings) {
      throw new Error('Expected chart settings.');
    }
    expect(appliedBar.chartSettings.mapAreaColor).toBeUndefined();
    expect(appliedBar.chartSettings.mapBorderColor).toBeUndefined();
  });

  it('keeps existing map colors when the brand map fields are missing', () => {
    const chart = createDefaultChartElement('chart-map');
    chart.chartType = 'map';
    chart.chartSettings = {
      ...chart.chartSettings,
      mapAreaColor: '#123456',
      mapBorderColor: '#654321',
    };

    expect(
      applyBrandToElement(chart, {
        ...brand,
        mapAreaColor: null,
        mapBorderColor: null,
      }),
    ).toMatchObject({
      chartSettings: {
        mapAreaColor: '#123456',
        mapBorderColor: '#654321',
      },
    });
  });
});

describe('applyBrandToDocument', () => {
  it('applies all slides immutably and records uploaded font faces', () => {
    const first = createDefaultCanvasDocument([
      { id: 'slide-1', name: 'Card 1', elements: [createDefaultTextElement('text-1')] },
      { id: 'slide-2', name: 'Card 2', elements: [createDefaultChartElement('chart-1')] },
    ]);
    const next = applyBrandToDocument(first, brand);

    expect(next).not.toBe(first);
    expect(first.slides[0]!.elements[0]).not.toMatchObject({ color: '#112233' });
    expect(next.slides[0]!.elements[0]).toMatchObject({ color: '#112233' });
    expect(next.slides[1]!.elements[0]).toMatchObject({
      palette: ['#112233', '#445566', '#778899'],
    });
    expect(next.fontAssets?.[0]?.family).toBe('Acme Sans');
  });

  it('leaves existing values unchanged when the brand field is missing', () => {
    const incomplete = {
      ...brand,
      defaultFont: null,
      textColor: null,
      shapeColor: null,
      brandColors: [],
      chartExtensionColors: [],
    };
    const text = createDefaultTextElement('text-1');
    expect(applyBrandToElement(text, incomplete)).toEqual(text);
  });

  it('embeds an uploaded chart font that is not the brand default', () => {
    const titleFont = {
      id: 'font-2',
      family: 'Acme Display',
      value: '"Acme Display", serif',
      source: 'upload' as const,
      faces: [
        {
          weight: 700,
          style: 'normal' as const,
          bucket: 'brand-fonts' as const,
          storagePath: 'user-1/brand-1/font-2/700-normal.woff2',
          mediaType: 'font/woff2',
          byteSize: 2048,
        },
      ],
    };
    const withChartFont = {
      ...brand,
      fonts: [...brand.fonts, titleFont],
      chartFonts: { title: titleFont.value },
    };

    const next = applyBrandToDocument(
      createDefaultCanvasDocument([
        { id: 'slide-1', name: 'Card 1', elements: [createDefaultChartElement('chart-1')] },
      ]),
      withChartFont,
    );

    expect(next.fontAssets?.map((asset) => asset.family)).toEqual([
      'Acme Sans',
      'Acme Display',
    ]);
  });
});
