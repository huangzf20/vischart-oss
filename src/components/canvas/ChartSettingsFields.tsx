/**
 * Schema-driven chart settings fields (Properties + Edit Data modal).
 * @author Mike
 */
import { useMemo } from 'react';
import type { BrandFont } from '../../lib/brandModel';
import type { ChartKind } from '../../lib/canvasModel';
import {
  DEFAULT_TITLE_STYLE,
  settingsFieldsFor,
  type ChartSettings,
  type ChartSettingsFieldDef,
  type ChartTextStyle,
  type ChartTitleAlign,
  type ChartTitleStyle,
} from '../../lib/chartSettings';
import { isSingleValueChart } from '../../lib/chartTypes';
import { CANVAS_BODY_FONT_FAMILY } from '../../lib/fonts';
import { getFallbackSolidColor } from '../../lib/gradientPaint';
import { isGradientValue } from '../../lib/colorPalettes';
import { type MapCountryInfo } from '../../lib/geoMaps';
import { resolveMapScope, type MapScope } from '../../lib/mapScope';
import { ColorPickerPopover } from './ColorPickerPopover';
import { FontFamilyPicker } from './FontFamilyPicker';
import { FuzzySelect } from './FuzzySelect';
import styles from './ChartSettingsFields.module.css';

export type ChartSettingsSeriesOption = {
  index: number;
  name: string;
};

export type ChartSettingsPatch = {
  chartSettings?: ChartSettings;
  labelSeriesIndex?: number | null;
  mapScope?: MapScope;
  title?: string;
  valueSeriesIndex?: number;
};

type ChartSettingsFieldsProps = {
  brandFonts?: BrandFont[];
  categoryLabel: string;
  chartSettings: ChartSettings;
  chartType: ChartKind;
  countries: MapCountryInfo[];
  labelSeriesIndex: number | null;
  mapScope: MapScope;
  onChange: (patch: ChartSettingsPatch) => void;
  seriesOptions: ChartSettingsSeriesOption[];
  /** Sunburst depth + level-2 group names, derived from the data table. */
  sunburstHierarchy?: { depth: number; groups: string[] };
  title: string;
  valueSeriesIndex: number;
  variant?: 'inspector' | 'modal';
};

const SUNBURST_COLOR_SEEDS = [
  '#14b8a6',
  '#6366f1',
  '#f59e0b',
  '#ec4899',
  '#10b981',
  '#3b82f6',
  '#ef4444',
  '#8b5cf6',
  '#0ea5e9',
  '#f97316',
];

/** Top-level settings use dark labels; children under a toggle stay muted. */
function fieldClassName(field: ChartSettingsFieldDef): string {
  return field.visibleWhen ? `${styles.field} ${styles.fieldMuted}` : styles.field;
}

export type ChartSettingsToggleContext = {
  chartType: ChartKind;
  seriesCount: number;
};

/** Effective checkbox value — matches inspector toggles when the setting is unset. */
export function resolveChartSettingsToggle(
  key: string,
  settings: ChartSettings,
  ctx: ChartSettingsToggleContext,
): boolean {
  if (key === 'showLegend') {
    return settings.showLegend ?? (isSingleValueChart(ctx.chartType) || ctx.seriesCount > 1);
  }
  if (key === 'showValueLabels') {
    return (
      settings.showValueLabels ??
      (isSingleValueChart(ctx.chartType) || ctx.chartType === 'horizontalBar')
    );
  }
  if (key === 'showTitle') {
    return settings.showTitle ?? true;
  }
  if (key === 'showXAxis' || key === 'showYAxis') {
    return (settings[key as 'showXAxis' | 'showYAxis'] as boolean | undefined) ?? true;
  }
  if (key === 'showGridLines') {
    return settings.showGridLines ?? true;
  }
  if (key === 'showAxisLine') {
    return settings.showAxisLine ?? false;
  }
  if (key === 'smooth') {
    return settings.smooth ?? true;
  }
  if (key === 'showLinePoints') {
    return settings.showLinePoints ?? true;
  }
  if (key === 'showLineEndArrow') {
    return settings.showLineEndArrow ?? false;
  }
  if (key === 'lineDashed') {
    return settings.lineDashed ?? false;
  }
  if (key === 'showVisualMap') {
    return settings.showVisualMap ?? true;
  }
  if (key === 'stacked') {
    return settings.stacked ?? false;
  }
  if (key === 'sunburstSolid') {
    return settings.sunburstSolid ?? true;
  }
  return Boolean(settings[key as keyof ChartSettings]);
}

/** Field visibility using a resolver so toggle defaults match the checkbox UI. */
export function isChartSettingsFieldVisible(
  field: ChartSettingsFieldDef,
  getDependencyValue: (key: string) => unknown,
): boolean {
  if (!field.visibleWhen) {
    return true;
  }
  return getDependencyValue(field.visibleWhen.key) === field.visibleWhen.equals;
}

/**
 * Shared chart settings fields driven by per-kind schemas.
 */
export function ChartSettingsFields({
  brandFonts,
  categoryLabel,
  chartSettings,
  chartType,
  countries,
  labelSeriesIndex,
  mapScope,
  onChange,
  seriesOptions,
  sunburstHierarchy,
  title,
  valueSeriesIndex,
  variant = 'inspector',
}: ChartSettingsFieldsProps) {
  const style = chartSettings;
  const setStyle = (patch: Partial<ChartSettings>) =>
    onChange({ chartSettings: { ...style, ...patch } });

  const setSunburstLevelColor = (index: number, color: string | null) => {
    const next = [...(style.sunburstLevelColors ?? [])];
    while (next.length <= index) {
      next.push(null);
    }
    next[index] = color;
    setStyle({ sunburstLevelColors: next });
  };

  const setSunburstGroupColor = (name: string, color: string | null) => {
    const next = { ...(style.sunburstGroupColors ?? {}) };
    if (color == null) {
      delete next[name];
    } else {
      next[name] = color;
    }
    setStyle({ sunburstGroupColors: next });
  };

  const seriesCount = seriesOptions.length;
  const resolvedMapScope = resolveMapScope(mapScope);
  const countryCode = resolvedMapScope.countryCode ?? 'US';
  const showCountryPicker = resolvedMapScope.level === 'country';

  const countryOptions = useMemo(
    () =>
      countries.map((country) => ({
        value: country.code,
        label: country.name && country.name !== country.code
          ? `${country.name} (${country.code})`
          : country.code,
      })),
    [countries],
  );

  const effectiveValueIndex = Math.min(
    Math.max(valueSeriesIndex, 0),
    Math.max(seriesCount - 1, 0),
  );
  const effectiveLabelIndex =
    labelSeriesIndex !== null && labelSeriesIndex < seriesCount
      ? labelSeriesIndex
      : null;

  const fields = settingsFieldsFor(chartType).filter((field) =>
    variant === 'inspector'
      ? field.placement === 'inspector'
      : field.placement === 'modal',
  );

  const rootClass =
    variant === 'modal' ? `${styles.root} ${styles.modal}` : styles.root;

  const toggleCtx: ChartSettingsToggleContext = { chartType, seriesCount };
  const toggleChecked = (key: string): boolean =>
    resolveChartSettingsToggle(key, style, toggleCtx);

  const renderTextStyle = (field: ChartSettingsFieldDef) => {
    const key = field.key as
      | 'legendStyle'
      | 'valueLabelStyle'
      | 'xAxisLabelStyle'
      | 'yAxisLabelStyle';
    const current: ChartTextStyle = style[key] ?? {};
    const colorValue = current.color ?? '#748094';
    const solidColor = isGradientValue(colorValue)
      ? getFallbackSolidColor(colorValue)
      : colorValue;
    return (
      <div className={styles.textStyleBlock} key={field.key}>
        <span className={styles.textStyleLabel}>{field.label}</span>
        <div className={styles.textStyleRow}>
          <FontFamilyPicker
            brandFonts={brandFonts}
            compact
            onChange={(fontFamily) =>
              setStyle({ [key]: { ...current, fontFamily } })
            }
            value={current.fontFamily ?? CANVAS_BODY_FONT_FAMILY}
          />
          <input
            aria-label={`${field.label} size`}
            className={styles.fontSizeInput}
            min={8}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next > 0) {
                setStyle({ [key]: { ...current, fontSize: next } });
              }
            }}
            type="number"
            value={current.fontSize ?? 11}
          />
          <ColorPickerPopover
            allowGradient={false}
            compact
            label={`${field.label} color`}
            onChange={(color) =>
              setStyle({
                [key]: {
                  ...current,
                  color: isGradientValue(color) ? getFallbackSolidColor(color) : color,
                },
              })
            }
            value={solidColor}
          />
        </div>
      </div>
    );
  };

  const renderTitleStyle = (field: ChartSettingsFieldDef) => {
    const current: ChartTitleStyle = style.titleStyle ?? {};
    const colorValue = current.color ?? DEFAULT_TITLE_STYLE.color ?? '#182231';
    const solidColor = isGradientValue(colorValue)
      ? getFallbackSolidColor(colorValue)
      : colorValue;
    return (
      <div className={styles.textStyleBlock} key={field.key}>
        <span className={styles.textStyleLabel}>{field.label}</span>
        <div className={styles.textStyleRow}>
          <FontFamilyPicker
            brandFonts={brandFonts}
            compact
            onChange={(fontFamily) =>
              setStyle({ titleStyle: { ...current, fontFamily } })
            }
            value={current.fontFamily ?? CANVAS_BODY_FONT_FAMILY}
          />
          <input
            aria-label={`${field.label} size`}
            className={styles.fontSizeInput}
            min={8}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next > 0) {
                setStyle({ titleStyle: { ...current, fontSize: next } });
              }
            }}
            type="number"
            value={current.fontSize ?? 15}
          />
          <ColorPickerPopover
            allowGradient={false}
            compact
            label={`${field.label} color`}
            onChange={(color) =>
              setStyle({
                titleStyle: {
                  ...current,
                  color: isGradientValue(color) ? getFallbackSolidColor(color) : color,
                },
              })
            }
            value={solidColor}
          />
        </div>
      </div>
    );
  };

  const renderTitleWeight = (field: ChartSettingsFieldDef) => {
    const current: ChartTitleStyle = style.titleStyle ?? {};
    const fontWeight = current.fontWeight ?? DEFAULT_TITLE_STYLE.fontWeight ?? 800;
    return (
      <label className={fieldClassName(field)} key={field.key}>
        <span>{field.label}</span>
        <select
          aria-label={field.label}
          onChange={(event) => {
            const next = Number(event.target.value) as ChartTitleStyle['fontWeight'];
            if (next === 400 || next === 600 || next === 700 || next === 800) {
              setStyle({ titleStyle: { ...current, fontWeight: next } });
            }
          }}
          value={fontWeight}
        >
          <option value={400}>Regular</option>
          <option value={600}>Semibold</option>
          <option value={700}>Bold</option>
          <option value={800}>Extra bold</option>
        </select>
      </label>
    );
  };

  const renderTitleAlign = (field: ChartSettingsFieldDef) => (
    <label className={fieldClassName(field)} key={field.key}>
      <span>{field.label}</span>
      <select
        onChange={(event) =>
          setStyle({ titleAlign: event.target.value as ChartTitleAlign })
        }
        value={style.titleAlign ?? 'left'}
      >
        <option value="left">Left</option>
        <option value="center">Center</option>
        <option value="right">Right</option>
      </select>
    </label>
  );

  const renderMapScope = () => (
    <div key="mapScope">
      <label className={styles.field}>
        <span>Map region</span>
        <select
          onChange={(event) => {
            const level = event.target.value as 'world' | 'country';
            if (level === 'world') {
              onChange({ mapScope: resolveMapScope({ level: 'world' }) });
              return;
            }
            onChange({
              mapScope: resolveMapScope({
                level: 'country',
                countryCode: resolvedMapScope.countryCode ?? 'US',
              }),
            });
          }}
          value={showCountryPicker ? 'country' : 'world'}
        >
          <option value="world">World</option>
          <option value="country">Country</option>
        </select>
      </label>
      {showCountryPicker ? (
        <FuzzySelect
          label="Country"
          onChange={(nextCode) =>
            onChange({
              mapScope: resolveMapScope({
                level: 'country',
                countryCode: nextCode,
              }),
            })
          }
          options={countryOptions}
          placeholder="Enter country name or code"
          value={countryCode}
        />
      ) : null}
    </div>
  );

  const fieldGroups: ChartSettingsFieldDef[][] = [];
  for (const field of fields) {
    const prevGroup = fieldGroups[fieldGroups.length - 1];
    if (field.row && prevGroup && prevGroup[0]?.row === field.row) {
      prevGroup.push(field);
    } else {
      fieldGroups.push([field]);
    }
  }

  const renderField = (field: ChartSettingsFieldDef) => {
        if (
          !isChartSettingsFieldVisible(field, (key) =>
            typeof field.visibleWhen?.equals === 'boolean'
              ? resolveChartSettingsToggle(key, style, toggleCtx)
              : style[key as keyof ChartSettings],
          )
        ) {
          return null;
        }

        const fieldClass = fieldClassName(field);

        if (field.control === 'mapScope') {
          return renderMapScope();
        }

        if (field.control === 'textStyle') {
          return renderTextStyle(field);
        }

        if (field.control === 'titleStyle') {
          return renderTitleStyle(field);
        }

        if (field.control === 'titleWeight') {
          return renderTitleWeight(field);
        }

        if (field.control === 'titleAlign') {
          return renderTitleAlign(field);
        }

        if (field.elementKey === 'title' || field.control === 'title') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <input
                onChange={(event) => onChange({ title: event.target.value })}
                value={title}
              />
            </label>
          );
        }

        if (field.elementKey === 'labelSeriesIndex') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  onChange({
                    labelSeriesIndex:
                      event.target.value === 'category'
                        ? null
                        : Number.parseInt(event.target.value, 10),
                  })
                }
                value={
                  effectiveLabelIndex === null
                    ? 'category'
                    : String(effectiveLabelIndex)
                }
              >
                <option value="category">{categoryLabel || 'Category'}</option>
                {seriesOptions.map((option) => (
                  <option key={option.index} value={String(option.index)}>
                    {option.name || `Series ${option.index + 1}`}
                  </option>
                ))}
              </select>
            </label>
          );
        }

        if (field.elementKey === 'valueSeriesIndex') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  onChange({
                    valueSeriesIndex: Number.parseInt(event.target.value, 10),
                  })
                }
                value={String(effectiveValueIndex)}
              >
                {seriesOptions.map((option) => (
                  <option key={option.index} value={String(option.index)}>
                    {option.name || `Series ${option.index + 1}`}
                  </option>
                ))}
              </select>
            </label>
          );
        }

        if (field.control === 'seriesMultiSelect') {
          const selected = new Set(style.lineSeriesIndexes ?? []);
          return (
            <div className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <div className={styles.seriesMultiSelect}>
                {seriesOptions.length === 0 ? (
                  <p className={styles.seriesMultiSelectEmpty}>No series</p>
                ) : (
                  seriesOptions.map((option) => {
                    const checked = selected.has(option.index);
                    return (
                      <label className={styles.seriesMultiSelectItem} key={option.index}>
                        <input
                          checked={checked}
                          onChange={(event) => {
                            const next = new Set(selected);
                            if (event.target.checked) {
                              next.add(option.index);
                            } else {
                              next.delete(option.index);
                            }
                            setStyle({
                              lineSeriesIndexes: [...next].sort((a, b) => a - b),
                            });
                          }}
                          type="checkbox"
                        />
                        <span>{option.name || `Series ${option.index + 1}`}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          );
        }

        if (field.control === 'toggle') {
          const key = field.key as keyof ChartSettings;
          return (
            <label className={styles.toggle} key={field.key}>
              <input
                checked={toggleChecked(field.key)}
                onChange={(event) =>
                  setStyle({ [key]: event.target.checked } as Partial<ChartSettings>)
                }
                type="checkbox"
              />
              <span>{field.label}</span>
            </label>
          );
        }

        if (field.control === 'text') {
          const key = field.key as 'valueLabelPrefix' | 'valueLabelUnit';
          const raw = style[key];
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <input
                onChange={(event) => setStyle({ [key]: event.target.value })}
                type="text"
                value={typeof raw === 'string' ? raw : ''}
              />
            </label>
          );
        }

        if (field.control === 'number') {
          const key = field.key as keyof ChartSettings;
          const raw = style[key];
          const value =
            typeof raw === 'number'
              ? raw
              : key === 'barWidth'
                ? 18
                : key === 'barBorderRadius'
                  ? 6
                  : key === 'barBottomRadius'
                    ? 2
                    : key === 'borderRadius'
                      ? 8
                      : key === 'padAngle'
                        ? 0
                        : key === 'startAngle'
                          ? 180
                          : key === 'gaugeLineWidth'
                            ? 16
                            : key === 'lineWidth'
                              ? 3
                              : key === 'symbolSize'
                                ? 12
                                : key === 'gridLineWidth'
                                  ? 1
                                  : key === 'treeNodeSize'
                                    ? 10
                                    : key === 'sunburstBorderRadius'
                                      ? 4
                                      : key === 'sunburstBorderWidth'
                                        ? 2
                                        : 0;
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <input
                min={0}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next) && next >= 0) {
                    setStyle({ [key]: next } as Partial<ChartSettings>);
                  }
                }}
                type="number"
                value={value}
              />
            </label>
          );
        }

        if (field.control === 'color') {
          const key = field.key as keyof ChartSettings;
          const raw = style[key];
          const colorValue = typeof raw === 'string' ? raw : undefined;
          const isBackground = key === 'backgroundColor';
          const allowGradient =
            isBackground ||
            key === 'divergingLeftColor' ||
            key === 'divergingRightColor';
          const defaultSolid =
            key === 'divergingLeftColor'
              ? '#ea4335'
              : key === 'divergingRightColor'
                ? '#4285f4'
                : key === 'mapAreaColor'
                  ? '#e8eef8'
                  : key === 'mapBorderColor'
                    ? '#9aadc8'
                    : key === 'visualMapMinColor'
                      ? '#eef3fd'
                      : key === 'visualMapMaxColor'
                        ? '#4285f4'
                        : key === 'mapLineColor'
                          ? '#4338ca'
                          : key === 'treeNodeColor'
                            ? '#10b981'
                            : key === 'treeLineColor'
                              ? '#c6d2e8'
                              : key === 'sunburstBorderColor'
                                ? '#ffffff'
                                : key === 'candlestickRisingColor'
                                  ? '#34a853'
                                  : key === 'candlestickFallingColor'
                                    ? '#ea4335'
                                    : '#4285f4';
          return (
            <div className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <ColorPickerPopover
                allowClear={isBackground}
                allowGradient={allowGradient}
                compact={!isBackground}
                label={field.label}
                onChange={(next) =>
                  setStyle({ [key]: next } as Partial<ChartSettings>)
                }
                placeholder={
                  isBackground && (!colorValue || colorValue === 'transparent')
                }
                value={
                  colorValue && colorValue !== 'transparent'
                    ? colorValue
                    : isBackground
                      ? '#ffffff'
                      : defaultSolid
                }
              />
            </div>
          );
        }

        if (field.key === 'legendAlign') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  setStyle({
                    legendAlign: event.target.value as ChartTitleAlign,
                  })
                }
                value={style.legendAlign ?? 'center'}
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </label>
          );
        }

        if (field.key === 'legendVerticalAlign') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  setStyle({
                    legendVerticalAlign: event.target.value as 'top' | 'bottom',
                  })
                }
                value={style.legendVerticalAlign ?? 'bottom'}
              >
                <option value="top">Top</option>
                <option value="bottom">Bottom</option>
              </select>
            </label>
          );
        }

        if (field.key === 'visualMapOrient') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  setStyle({
                    visualMapOrient: event.target.value as 'horizontal' | 'vertical',
                  })
                }
                value={style.visualMapOrient ?? 'horizontal'}
              >
                <option value="horizontal">Horizontal</option>
                <option value="vertical">Vertical</option>
              </select>
            </label>
          );
        }

        if (field.key === 'waterfallTotalPosition') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  setStyle({
                    waterfallTotalPosition: event.target.value as 'left' | 'right',
                  })
                }
                value={style.waterfallTotalPosition ?? 'left'}
              >
                <option value="left">Total on left</option>
                <option value="right">Total on right</option>
              </select>
            </label>
          );
        }

        if (field.key === 'sunburstLabelRotate') {
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  setStyle({
                    sunburstLabelRotate: event.target.value as
                      | 'radial'
                      | 'tangential'
                      | 'none',
                  })
                }
                value={style.sunburstLabelRotate ?? 'radial'}
              >
                <option value="radial">Radial</option>
                <option value="tangential">Tangential</option>
                <option value="none">None</option>
              </select>
            </label>
          );
        }

        if (field.key === 'sunburstColorMode') {
          const fallback = chartType === 'sunburstLevel' ? 'level' : 'group';
          return (
            <label className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <select
                onChange={(event) =>
                  setStyle({
                    sunburstColorMode: event.target.value as 'level' | 'group',
                  })
                }
                value={style.sunburstColorMode ?? fallback}
              >
                <option value="group">Groups</option>
                <option value="level">Levels</option>
              </select>
            </label>
          );
        }

        if (field.control === 'sunburstColors') {
          const mode =
            style.sunburstColorMode ??
            (chartType === 'sunburstLevel' ? 'level' : 'group');
          const swatch = (
            key: string,
            label: string,
            stored: string | null | undefined,
            seedIndex: number,
            onPick: (color: string | null) => void,
          ) => {
            const seed = SUNBURST_COLOR_SEEDS[seedIndex % SUNBURST_COLOR_SEEDS.length]!;
            return (
              <div className={styles.field} key={key}>
                <span>{label}</span>
                <ColorPickerPopover
                  allowClear
                  compact
                  label={label}
                  onChange={(next) => onPick(next === 'transparent' ? null : next)}
                  placeholder={stored == null}
                  value={stored ?? seed}
                />
              </div>
            );
          };

          if (mode === 'level') {
            const depth = Math.max(sunburstHierarchy?.depth ?? 0, 1);
            const levelColors = style.sunburstLevelColors ?? [];
            return (
              <div className={fieldClass} key={field.key}>
                <span>{field.label}</span>
                <div className={styles.sunburstColorList}>
                  {Array.from({ length: depth }, (_, index) =>
                    swatch(
                      `level-${index}`,
                      `Level ${index + 1}`,
                      levelColors[index] ?? null,
                      index,
                      (color) => setSunburstLevelColor(index, color),
                    ),
                  )}
                </div>
              </div>
            );
          }

          const groups = sunburstHierarchy?.groups ?? [];
          const groupColors = style.sunburstGroupColors ?? {};
          if (groups.length === 0) {
            return null;
          }
          return (
            <div className={fieldClass} key={field.key}>
              <span>{field.label}</span>
              <div className={styles.sunburstColorList}>
                {groups.map((name, index) =>
                  swatch(
                    `group-${name}`,
                    name,
                    groupColors[name] ?? null,
                    index,
                    (color) => setSunburstGroupColor(name, color),
                  ),
                )}
              </div>
            </div>
          );
        }

        return null;
  };

  return (
    <div className={rootClass}>
      {fieldGroups.map((group) => {
        const rowId = group[0]?.row;
        if (rowId) {
          const rendered = group.map((field) => renderField(field)).filter(Boolean);
          if (rendered.length === 0) {
            return null;
          }
          return (
            <div className={styles.fieldRow} key={rowId}>
              {rendered}
            </div>
          );
        }
        return renderField(group[0]!);
      })}
    </div>
  );
}
