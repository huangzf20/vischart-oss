import * as echarts from 'echarts';
import { memo, useEffect, useMemo, useRef } from 'react';
import { registerChartInstance } from '../lib/chartInstanceRegistry';
import { createDefaultChartElement, type ChartElement } from '../lib/canvasModel';
import { buildChartOption } from '../lib/chartOptions';
import { isGeoCoordChart, isMapChart } from '../lib/chartTypes';
import { prefetchGeoCoords } from '../lib/geocodeClient';
import { ensureMapRegistered, isMapScopeRegistered } from '../lib/geoMaps';
import { collectMapPlaceNames } from '../lib/mapPlaceNames';
import { resolveMapScope } from '../lib/mapScope';

type EChartPreviewProps = {
  chart?: ChartElement;
  compact?: boolean;
  /** When true, mapLines plays trail/ripple motion (CPU-heavy on world maps). */
  mapMotion?: boolean;
  /** When false, map series skip hover hit-testing. Default: true. */
  mapInteractive?: boolean;
  /**
   * Artboard CSS zoom (e.g. 0.84). Charts live inside `transform: scale()`, so we
   * lower devicePixelRatio to avoid rendering more pixels than are on screen.
   */
  zoomScale?: number;
};

/** Fingerprint chart fields that affect ECharts options (avoids thrashing setOption). */
function chartOptionKey(
  chart: ChartElement,
  compact: boolean,
  mapMotion: boolean,
  mapInteractive: boolean,
): string {
  return [
    chart.id,
    chart.chartType,
    chart.title,
    chart.seriesLabel,
    // halfDonut layout is pixel-based from frame size
    String(chart.width),
    String(chart.height),
    compact ? '1' : '0',
    mapMotion ? '1' : '0',
    mapInteractive ? '1' : '0',
    JSON.stringify(chart.mapScope ?? null),
    JSON.stringify(chart.chartSettings ?? null),
    JSON.stringify(chart.palette),
    JSON.stringify(chart.data),
    String(chart.valueSeriesIndex ?? ''),
    String(chart.labelSeriesIndex ?? ''),
  ].join('\u001f');
}

function resolveDevicePixelRatio(zoomScale: number): number {
  const screenDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  // Match on-screen pixels under CSS artboard scale; floor so zoomed-out maps stay cheap.
  return Math.max(0.75, screenDpr * Math.min(1, Math.max(0.25, zoomScale)));
}

function EChartPreviewInner({
  chart,
  compact = false,
  mapMotion = false,
  mapInteractive = true,
  zoomScale = 1,
}: EChartPreviewProps) {
  const chartRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const lastOptionKeyRef = useRef<string>('');
  const lastPrefetchSigRef = useRef<string>('');
  const previewChart = useMemo(() => chart ?? createDefaultChartElement('preview-chart'), [chart]);
  const registryId = chart?.id;
  const optionKey = chartOptionKey(previewChart, compact, mapMotion, mapInteractive);
  // Bucket zoom so tiny slider jitter does not dispose/recreate the instance.
  const dprBucket = Math.round(zoomScale * 20) / 20;

  useEffect(() => {
    if (!chartRef.current) {
      return undefined;
    }

    const instance = echarts.init(chartRef.current, null, {
      renderer: 'canvas',
      devicePixelRatio: resolveDevicePixelRatio(dprBucket),
    });
    instanceRef.current = instance;
    lastOptionKeyRef.current = '';
    if (registryId) {
      registerChartInstance(registryId, instance);
    }

    const resize = () => {
      instance.resize();
    };
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
    if (observer && chartRef.current) {
      observer.observe(chartRef.current);
    }
    window.addEventListener('resize', resize);

    return () => {
      window.removeEventListener('resize', resize);
      observer?.disconnect();
      if (registryId) {
        registerChartInstance(registryId, null);
      }
      instance.dispose();
      instanceRef.current = null;
    };
  }, [registryId, dprBucket]);

  // Frame size can change without ResizeObserver firing when the inner zrender
  // root still has a larger fixed px size (grid min-content). Sync explicitly.
  useEffect(() => {
    instanceRef.current?.resize();
  }, [previewChart.width, previewChart.height]);

  useEffect(() => {
    let cancelled = false;
    const apply = (force = false) => {
      if (cancelled || !instanceRef.current) {
        return;
      }
      if (!force && lastOptionKeyRef.current === optionKey) {
        return;
      }
      lastOptionKeyRef.current = optionKey;
      instanceRef.current.setOption(
        buildChartOption(previewChart, compact, false, { mapMotion, mapInteractive }),
        true,
      );
    };

    const fonts = globalThis.document.fonts;
    const redrawForFonts = () => apply(true);
    fonts.addEventListener('loadingdone', redrawForFonts);

    if (!isMapChart(previewChart.chartType)) {
      apply();
      return () => {
        cancelled = true;
        fonts.removeEventListener('loadingdone', redrawForFonts);
      };
    }

    const scope = resolveMapScope(previewChart.mapScope);
    if (!isMapScopeRegistered(scope)) {
      apply(true);
    }

    void (async () => {
      // Registering the base map must not wait for place lookups:
      // the map remains useful even if a city cannot be geocoded.
      await ensureMapRegistered(scope);
      apply(true);

      // Area maps fill regions by name — they never need lng/lat, so skip the
      // geocoder entirely (this is what was hammering the dev backend).
      if (!isGeoCoordChart(previewChart.chartType)) {
        return;
      }

      const names = collectMapPlaceNames(previewChart);
      const prefetchSig = JSON.stringify([scope, names]);
      if (lastPrefetchSigRef.current === prefetchSig) {
        return;
      }
      lastPrefetchSigRef.current = prefetchSig;

      await prefetchGeoCoords(names, scope);
      apply(true);
    })();

    return () => {
      cancelled = true;
      fonts.removeEventListener('loadingdone', redrawForFonts);
    };
  }, [compact, previewChart, optionKey, mapMotion, mapInteractive, dprBucket]);

  return <div className="echart-preview" ref={chartRef} />;
}

/**
 * Every prop is a value, so memoizing is safe — and worthwhile: panning or
 * zooming the artboard re-renders the whole slide, and each chart otherwise
 * re-runs its option fingerprint and effect comparisons for nothing.
 */
export const EChartPreview = memo(EChartPreviewInner);
