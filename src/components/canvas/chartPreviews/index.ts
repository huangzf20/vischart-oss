import type { ChartKind } from '../../../lib/canvasModel';

const PREVIEW_BASE = '/chart-previews';

/** PNG overrides for previews that are easier to supply as bitmaps. Author: Mike */
const previewExtByKind: Partial<Record<ChartKind, 'png' | 'svg'>> = {
  map: 'png',
  mapLines: 'png',
  mapScatter: 'png',
  mapPie: 'png',
};

/** Static preview under public/chart-previews/{kind}.{svg|png}. Author: Mike */
export function getChartPreviewSrc(chartType: ChartKind): string {
  const ext = previewExtByKind[chartType] ?? 'svg';
  return `${PREVIEW_BASE}/${chartType}.${ext}`;
}
