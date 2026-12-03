import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BrandFont } from '../../lib/brandModel';
import type {
  CanvasElement,
  CanvasElementPatch,
  ChartKind,
  ShapeElement,
} from '../../lib/canvasModel';
import { isLineLikeShape, shapeSupportsRichContent } from '../../lib/canvasModel';
import {
  resolveShapeStrokeStyle,
  shapeSupportsCornerRadius,
} from '../../lib/canvasShapes';
import {
  resolveChartSettings,
  switchChartSettings,
} from '../../lib/chartSettings';
import {
  chartGroups,
  chartTypeDefs,
  getChartTypeDef,
  isMapChart,
  shouldResetDataForChartTypeChange,
} from '../../lib/chartTypes';
import { loadMapCatalog, type MapCountryInfo } from '../../lib/geoMaps';
import { resolveMapScope } from '../../lib/mapScope';
import { normalizeCanvasFontFamily } from '../../lib/fonts';
import { formatLetterSpacingEm, readLetterSpacingEm } from '../../lib/textMeasure';
import { FontFamilyPicker } from './FontFamilyPicker';
import { isCanvasIconSrc } from '../../lib/canvasIconSvg';
import {
  patchChartBoxStyle,
  resolveChartBoxStyle,
} from '../../lib/chartBoxStyle';
import { isGradientImageSrc, isSvgDataImageSrc } from '../../lib/imageStyle';
import { isSvgImageSrc } from '../../lib/canvasSvgImage';
import { ColorPickerPopover } from './ColorPickerPopover';
import { BoxStyleFields } from './BoxStyleFields';
import { ImageStyleFields } from './ImageStyleFields';
import { ChartColorFields } from './ChartColorFields';
import { ChartDataTableModal } from './ChartDataTableModal';
import { ChartSettingsFields } from './ChartSettingsFields';
import { SvgColorFields } from './SvgColorFields';
import { ShapeContentFields } from './ShapeContentFields';
import { ShapePatternFields } from './ShapePatternFields';
import { ShapeStyleFields } from './ShapeStyleFields';
import { FeedbackModal } from '../feedback/FeedbackModal';
import styles from './Inspector.module.css';

const MAP_NOTICE_DISMISSED_KEY = 'chart-map-properties-notice-dismissed';

function readMapNoticeDismissed(): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  try {
    return localStorage.getItem(MAP_NOTICE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMapNoticeDismissed(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(MAP_NOTICE_DISMISSED_KEY, '1');
  } catch {
    // Ignore quota / private-mode failures; tip still hides for this session.
  }
}

type ElementInspectorProps = {
  brandFonts?: BrandFont[];
  /** Resolved preview URL when the element paints an `asset:` image. */
  displaySrc?: string;
  element: CanvasElement;
  /** True while the canvas crop overlay is active for this image. */
  isCropping?: boolean;
  onChange: (patch: CanvasElementPatch) => void;
  onStartCrop?: () => void;
};

export function ElementInspector({
  brandFonts,
  displaySrc,
  element,
  isCropping,
  onChange,
  onStartCrop,
}: ElementInspectorProps) {
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [countries, setCountries] = useState<MapCountryInfo[]>([]);
  const [mapNoticeDismissed, setMapNoticeDismissed] = useState(readMapNoticeDismissed);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  useEffect(() => {
    setDataModalOpen(false);
  }, [element.id]);

  useEffect(() => {
    if (element.type !== 'chart' || !isMapChart(element.chartType)) {
      return undefined;
    }
    let cancelled = false;
    void loadMapCatalog().then((list) => {
      if (!cancelled) {
        setCountries(list);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [element]);

  if (element.type === 'chart') {
    const settings = resolveChartSettings(element);
    const seriesOptions = element.data.series.map((series, index) => ({
      index,
      name: series.name,
    }));

    return (
      <>
        {isMapChart(element.chartType) && !mapNoticeDismissed ? (
          <div className={styles.mapNotice} role="note">
            <Info aria-hidden className={styles.mapNoticeIcon} size={16} strokeWidth={2} />
            <p className={styles.mapNoticeBody}>
              Map boundaries may lag behind real-world updates. If you believe a map is
              incorrect, please{' '}
              <button
                className={styles.mapNoticeLink}
                onClick={() => setFeedbackOpen(true)}
                type="button"
              >
                send feedback
              </button>
              .
            </p>
            <button
              className={styles.mapNoticeDismiss}
              onClick={() => {
                writeMapNoticeDismissed();
                setMapNoticeDismissed(true);
              }}
              type="button"
            >
              Got it
            </button>
          </div>
        ) : null}
        {feedbackOpen ? <FeedbackModal onClose={() => setFeedbackOpen(false)} /> : null}

        <div className={styles.section}>
          <p>Data</p>
          <button
            className={styles.dataAction}
            onClick={() => setDataModalOpen(true)}
            type="button"
          >
            Edit Data & Colors
          </button>
          <ChartColorFields element={element} onChange={onChange} />
        </div>

        <div className={styles.section}>
          <p>Chart Settings</p>
          <label className={`${styles.field} ${styles.fieldPrimary}`}>
            <span>Chart Type</span>
            <select
              onChange={(event) => {
                const nextType = event.target.value as ChartKind;
                const nextSettings = switchChartSettings(
                  element.chartType,
                  nextType,
                  resolveChartSettings(element),
                );
                if (shouldResetDataForChartTypeChange(element.chartType, nextType)) {
                  const definition = getChartTypeDef(nextType);
                  onChange({
                    chartType: nextType,
                    chartSettings: nextSettings,
                    title: definition.defaultTitle,
                    seriesLabel: definition.defaultSeriesLabel,
                    data: structuredClone(definition.defaultData),
                    valueSeriesIndex: 0,
                    labelSeriesIndex: null,
                    mapScope: isMapChart(nextType)
                      ? resolveMapScope(element.mapScope)
                      : element.mapScope,
                  });
                  return;
                }
                onChange({ chartType: nextType, chartSettings: nextSettings });
              }}
              value={element.chartType}
            >
              {chartGroups.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {chartTypeDefs
                    .filter((def) => def.group === group.id)
                    .map((def) => (
                      <option key={def.kind} value={def.kind}>
                        {def.label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>

          <ChartSettingsFields
            brandFonts={brandFonts}
            categoryLabel="Category"
            chartSettings={settings}
            chartType={element.chartType}
            countries={countries}
            labelSeriesIndex={element.labelSeriesIndex ?? null}
            mapScope={resolveMapScope(element.mapScope)}
            onChange={(patch) => onChange(patch)}
            seriesOptions={seriesOptions}
            title={element.title}
            valueSeriesIndex={element.valueSeriesIndex ?? 0}
            variant="inspector"
          />
        </div>

        <div className={styles.section}>
          <p>Box Style</p>
          <BoxStyleFields
            boxStyle={resolveChartBoxStyle(element)}
            onChange={(patch) =>
              onChange({
                boxStyle: patchChartBoxStyle(element.boxStyle, patch),
              })
            }
          />
        </div>

        {dataModalOpen ? (
          <ChartDataTableModal
            brandFonts={brandFonts}
            element={element}
            key={element.id}
            onCancel={() => setDataModalOpen(false)}
            onCommit={(patch) => {
              onChange(patch);
              setDataModalOpen(false);
            }}
          />
        ) : null}
      </>
    );
  }

  if (element.type === 'text') {
    return (
      <div className={styles.section}>
        <p>Text Editor</p>
        <label className={styles.field}>
          <span>Content</span>
          <textarea
            onChange={(event) => onChange({ content: event.target.value })}
            value={element.content}
          />
        </label>
        <div className={`${styles.fieldGrid} ${styles.two}`}>
          <label className={styles.field}>
            <span>Font Size</span>
            <input
              onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
              type="number"
              value={element.fontSize}
            />
          </label>
          <label className={styles.field}>
            <span>Weight</span>
            <input
              onChange={(event) => onChange({ fontWeight: Number(event.target.value) })}
              step="100"
              type="number"
              value={element.fontWeight}
            />
          </label>
        </div>
        <label className={styles.field}>
          <span>Letter Spacing (em)</span>
          <input
            onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isNaN(next)) {
                return;
              }
              onChange({ letterSpacing: formatLetterSpacingEm(next) });
            }}
            step="0.01"
            type="number"
            value={readLetterSpacingEm(element.letterSpacing, element.fontSize)}
          />
        </label>
        <label className={styles.field}>
          <span>Curve ({element.curveAmount ?? 0})</span>
          <input
            max="100"
            min="-100"
            onChange={(event) => {
              const next = Number(event.target.value);
              onChange({ curveAmount: next === 0 ? undefined : next });
            }}
            step="1"
            type="range"
            value={element.curveAmount ?? 0}
          />
        </label>
        <div className={styles.field}>
          <span>Font Family</span>
          <FontFamilyPicker
            brandFonts={brandFonts}
            onChange={(fontFamily) => onChange({ fontFamily })}
            value={normalizeCanvasFontFamily(element.fontFamily, element.role)}
          />
        </div>
        <div className={`${styles.fieldGrid} ${styles.two}`}>
          <div className={styles.field}>
            <span>Color</span>
            <ColorPickerPopover
              allowGradient
              label="Text color"
              onChange={(color) => onChange({ color })}
              value={element.color}
            />
          </div>
          <div className={styles.field}>
            <span>Background</span>
            <ColorPickerPopover
              allowClear
              allowGradient
              label="Text background"
              onChange={(backgroundColor) => onChange({ backgroundColor })}
              placeholder={
                !element.backgroundColor || element.backgroundColor === 'transparent'
              }
              value={
                element.backgroundColor && element.backgroundColor !== 'transparent'
                  ? element.backgroundColor
                  : '#ffffff'
              }
            />
          </div>
        </div>
        <div className={styles.axisToggles}>
          <label className={styles.toggle}>
            <input
              checked={Boolean(element.underline)}
              onChange={(event) =>
                onChange({ underline: event.target.checked || undefined })
              }
              type="checkbox"
            />
            <span>Underline</span>
          </label>
          <label className={styles.toggle}>
            <input
              checked={Boolean(element.strikethrough)}
              onChange={(event) =>
                onChange({ strikethrough: event.target.checked || undefined })
              }
              type="checkbox"
            />
            <span>Strikethrough</span>
          </label>
        </div>
        <label className={styles.field}>
          <span>Align</span>
          <select
            onChange={(event) =>
              onChange({ align: event.target.value as 'left' | 'center' | 'right' })
            }
            value={element.align}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
    );
  }

  if (element.type === 'shape') {
    return (
      <div className={styles.section}>
        <p>Shape Editor</p>
        <ShapeStyleFields
          disableFill={isLineLikeShape(element.shapeKind)}
          fill={element.fill}
          onChange={onChange}
          opacity={element.opacity ?? 1}
          radius={element.radius ?? 0}
          shadow={element.shadow ?? 'none'}
          showCornerRadius={shapeSupportsCornerRadius(element.shapeKind)}
          stroke={element.stroke ?? '#4285f4'}
          strokeStyle={resolveShapeStrokeStyle(element)}
          strokeWidth={element.strokeWidth ?? 2}
        />
        {shapeSupportsRichContent(element.shapeKind) ? (
          <ShapePatternFields element={element} onChange={onChange} />
        ) : null}
        {shapeSupportsRichContent(element.shapeKind) ? (
          <ShapeContentFields
            brandFonts={brandFonts}
            element={element}
            fillImageSrc={displaySrc}
            onChange={onChange}
          />
        ) : null}
        {element.shapeKind === 'arrow' ? (
          <label className={styles.field}>
            <span>Arrow Head</span>
            <select
              onChange={(event) =>
                onChange({ arrowHead: event.target.value as ShapeElement['arrowHead'] })
              }
              value={element.arrowHead ?? 'end'}
            >
              <option value="end">End</option>
              <option value="start">Start</option>
              <option value="both">Both</option>
              <option value="none">None</option>
            </select>
          </label>
        ) : null}
      </div>
    );
  }

  if (element.type === 'image' && isCanvasIconSrc(element.src)) {
    return (
      <div className={styles.section}>
        <p>Icon Editor</p>
        <SvgColorFields element={element} onChange={onChange} />
        <label className={styles.field}>
          <span>Opacity</span>
          <input
            max="1"
            min="0"
            onChange={(event) => onChange({ opacity: Number(event.target.value) })}
            step="0.05"
            type="range"
            value={element.opacity ?? 1}
          />
        </label>
      </div>
    );
  }

  return (
    <>
      {isSvgImageSrc(element.src) ? (
        <div className={styles.section}>
          <p>SVG Colors</p>
          <SvgColorFields
            colorLabel="SVG color"
            element={element}
            onChange={onChange}
            resettable
            src={displaySrc ?? element.src}
          />
        </div>
      ) : null}
      <ImageStyleFields
        cropDisabled={isGradientImageSrc(element.src) || isSvgDataImageSrc(element.src)}
        element={element}
        isCropping={isCropping}
        onChange={onChange}
        onStartCrop={onStartCrop}
      />
    </>
  );
}
