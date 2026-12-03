import { Info } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { BrandFont } from '../../lib/brandModel';
import type {
  CanvasElementPatch,
  ChartElement,
  ChartKind,
} from '../../lib/canvasModel';
import {
  resolveChartSettings,
  switchChartSettings,
  type ChartSettings,
} from '../../lib/chartSettings';
import {
  canDeleteColumn,
  canDeleteRow,
  cellToTsv,
  clearColumn,
  clearRows,
  columnToTsv,
  deleteColumns,
  deleteRow,
  fromDraft,
  insertColumn,
  insertRow,
  pasteTsv,
  rowToTsv,
  rowsToTsv,
  setCell,
  setCellColor,
  setCellMarkPoint,
  setColumnColor,
  setColumnFormat,
  setColumnName,
  setRowColor,
  sortByColumn,
  toDraft,
  type ColumnFormat,
  type TableDraft,
} from '../../lib/chartTableDraft';
import {
  chartGroups,
  chartTypeDefs,
  getChartGroup,
  getChartTypeDef,
  isMapChart,
  hasFixedDataTableColumns,
  hasFixedDataTableRows,
  isSingleValueChart,
  shouldResetDataForChartTypeChange,
  usesRelationshipEdges,
} from '../../lib/chartTypes';
import { getLeftAnchoredContextMenuPosition } from '../../lib/contextMenuPosition';
import { isGradientValue } from '../../lib/colorPalettes';
import { getFallbackSolidColor } from '../../lib/gradientPaint';
import { loadMapCatalog, type MapCountryInfo } from '../../lib/geoMaps';
import { resolveMapScope, type MapScope } from '../../lib/mapScope';
import { EChartPreview } from '../EChartPreview';
import { ChartSettingsFields } from './ChartSettingsFields';
import { ColorPickerPopover } from './ColorPickerPopover';
import { PlaceCombobox } from './PlaceCombobox';
import styles from './ChartDataTableModal.module.css';

const TABLE_TIP_DISMISSED_KEY = 'chart-data-table-tip-dismissed';

function readTableTipDismissed(): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  try {
    return localStorage.getItem(TABLE_TIP_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeTableTipDismissed(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(TABLE_TIP_DISMISSED_KEY, '1');
  } catch {
    // Ignore quota / private-mode failures; tip still hides for this session.
  }
}

type ChartDataTableModalProps = {
  brandFonts?: BrandFont[];
  element: ChartElement;
  onCancel: () => void;
  onCommit: (patch: CanvasElementPatch) => void;
};

type MenuTarget =
  | { kind: 'cell'; rowIndex: number; columnIndex: number }
  | { kind: 'column'; columnIndex: number }
  | { kind: 'row'; rowIndex: number };

type ContextMenuState = {
  x: number;
  y: number;
  target: MenuTarget;
};

type Selection =
  | { kind: 'column'; columnIndex: number }
  | { kind: 'row'; rowIndexes: number[]; anchor: number }
  | null;

function rangeIndexes(from: number, to: number): number[] {
  const start = Math.min(from, to);
  const end = Math.max(from, to);
  return Array.from({ length: end - start + 1 }, (_, offset) => start + offset);
}

function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
}

function hexToTint(color: string): string {
  const solid = isGradientValue(color) ? getFallbackSolidColor(color) : color;
  if (/^#[0-9a-fA-F]{6}$/.test(solid)) {
    return `${solid}2b`;
  }
  return solid;
}

function ColorMenuIcon() {
  return (
    <svg
      aria-hidden="true"
      className={styles.colorMenuIcon}
      height="14"
      viewBox="0 0 14 14"
      width="14"
    >
      <rect fill="#4285f4" height="6" rx="1.5" width="6" x="0" y="0" />
      <rect fill="#34a853" height="6" rx="1.5" width="6" x="8" y="0" />
      <rect fill="#fbbc04" height="6" rx="1.5" width="6" x="0" y="8" />
      <rect fill="#ea4335" height="6" rx="1.5" width="6" x="8" y="8" />
    </svg>
  );
}

function MarkPointMenuIcon() {
  return (
    <svg
      aria-hidden="true"
      className={styles.markMenuIcon}
      fill="none"
      height="14"
      viewBox="0 0 14 14"
      width="14"
    >
      <path
        d="M7 1.5c-2.2 0-4 1.7-4 3.8 0 2.6 4 7.2 4 7.2s4-4.6 4-7.2c0-2.1-1.8-3.8-4-3.8Z"
        fill="#5b6cff"
      />
      <circle cx="7" cy="5.2" fill="#fff" r="1.4" />
    </svg>
  );
}

export function ChartDataTableModal({
  brandFonts,
  element,
  onCancel,
  onCommit,
}: ChartDataTableModalProps) {
  const [draft, setDraft] = useState<TableDraft>(() =>
    toDraft(element.data, {
      mapLines: element.chartType === 'mapLines',
      relationshipEdges: usesRelationshipEdges(element.chartType),
    }),
  );
  const [chartType, setChartType] = useState<ChartKind>(element.chartType);
  const [chartSettings, setChartSettings] = useState<ChartSettings>(() =>
    resolveChartSettings(element),
  );
  const [valueSeriesIndex, setValueSeriesIndex] = useState<number>(
    element.valueSeriesIndex ?? 0,
  );
  const [labelSeriesIndex, setLabelSeriesIndex] = useState<number | null>(
    element.labelSeriesIndex ?? null,
  );
  const [mapScope, setMapScopeState] = useState<MapScope>(() =>
    resolveMapScope(element.mapScope),
  );
  const [countries, setCountries] = useState<MapCountryInfo[]>([]);
  const [title, setTitle] = useState(element.title);
  const [seriesLabel, setSeriesLabel] = useState(element.seriesLabel);
  const [selection, setSelection] = useState<Selection>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const [openSubmenu, setOpenSubmenu] = useState<'format' | null>(null);
  const [colorPicker, setColorPicker] = useState<{
    target: MenuTarget;
    x: number;
    y: number;
  } | null>(null);
  const [anchorCell, setAnchorCell] = useState<{ row: number; col: number }>({
    row: 0,
    col: 0,
  });
  const [tableTipDismissed, setTableTipDismissed] = useState(readTableTipDismissed);
  const menuRef = useRef<HTMLDivElement>(null);
  const modKey = useMemo(() => (isMacPlatform() ? '⌘' : 'Ctrl'), []);

  const seriesCount = draft.columns.length - 1;
  const effectiveValueIndex = Math.min(Math.max(valueSeriesIndex, 0), seriesCount - 1);
  const effectiveLabelIndex =
    labelSeriesIndex !== null && labelSeriesIndex < seriesCount ? labelSeriesIndex : null;
  const singleValue = isSingleValueChart(chartType);
  const mapChart = isMapChart(chartType);
  const mapLines = chartType === 'mapLines';
  const relationshipEdges = usesRelationshipEdges(chartType);
  const fixedRows = hasFixedDataTableRows(chartType);
  const fixedColumns =
    mapLines || relationshipEdges || hasFixedDataTableColumns(chartType);
  const lineFamily = getChartGroup(chartType) === 'line';
  /** OHLC colors come from Properties (Rising/Falling), not the data table. */
  const hideTableColors = chartType === 'candlestick';
  const resolvedMapScope = resolveMapScope(mapScope);
  const seriesOptions = draft.columns.slice(1).map((column, index) => ({
    index,
    name: column.name,
  }));

  const sunburstHierarchy = useMemo(() => {
    let depth = 0;
    const groups: string[] = [];
    for (const row of draft.rows) {
      const parts = (row.cells[0] ?? '')
        .split('/')
        .map((part) => part.trim())
        .filter(Boolean);
      if (parts.length > depth) {
        depth = parts.length;
      }
      if (parts.length >= 2 && !groups.includes(parts[1]!)) {
        groups.push(parts[1]!);
      }
    }
    return { depth, groups };
  }, [draft.rows]);

  useEffect(() => {
    if (!mapChart) {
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
  }, [mapChart]);

  const previewElement = useMemo<ChartElement>(
    () => ({
      ...element,
      id: `${element.id}-modal-preview`,
      chartType,
      title,
      seriesLabel,
      data: fromDraft(draft, { mapLines, relationshipEdges }),
      // Keep the modal preview focused on the chart body; title is edited in settings.
      chartSettings: {
        ...chartSettings,
        showTitle: false,
      },
      valueSeriesIndex: effectiveValueIndex,
      labelSeriesIndex: effectiveLabelIndex,
      mapScope: mapChart ? resolvedMapScope : element.mapScope,
    }),
    [
      chartSettings,
      chartType,
      draft,
      effectiveLabelIndex,
      effectiveValueIndex,
      element,
      mapChart,
      mapLines,
      relationshipEdges,
      resolvedMapScope,
      seriesLabel,
      title,
    ],
  );

  const commit = () => {
    const nextData = fromDraft(draft, { mapLines, relationshipEdges });
    onCommit({
      data: nextData,
      chartType,
      title,
      chartSettings,
      valueSeriesIndex: effectiveValueIndex,
      labelSeriesIndex: effectiveLabelIndex,
      ...(mapChart ? { mapScope: resolvedMapScope } : {}),
      ...(nextData.series.length === 1
        ? { seriesLabel: nextData.series[0]?.name ?? seriesLabel }
        : { seriesLabel }),
    });
  };

  const changeChartType = (nextType: ChartKind) => {
    if (shouldResetDataForChartTypeChange(chartType, nextType)) {
      const definition = getChartTypeDef(nextType);
      setDraft(
        toDraft(structuredClone(definition.defaultData), {
          mapLines: nextType === 'mapLines',
          relationshipEdges: usesRelationshipEdges(nextType),
        }),
      );
      setTitle(definition.defaultTitle);
      setSeriesLabel(definition.defaultSeriesLabel);
      setValueSeriesIndex(0);
      setLabelSeriesIndex(null);
    } else if (
      nextType === 'mapLines' ||
      chartType === 'mapLines' ||
      usesRelationshipEdges(nextType) !== usesRelationshipEdges(chartType)
    ) {
      setDraft(
        toDraft(fromDraft(draft, { mapLines, relationshipEdges }), {
          mapLines: nextType === 'mapLines',
          relationshipEdges: usesRelationshipEdges(nextType),
        }),
      );
    }
    setChartSettings(switchChartSettings(chartType, nextType, chartSettings));
    setChartType(nextType);
  };

  const copySelection = (target?: MenuTarget) => {
    const active =
      target ??
      (selection?.kind === 'column'
        ? ({ kind: 'column', columnIndex: selection.columnIndex } as MenuTarget)
        : selection?.kind === 'row'
          ? ({ kind: 'row', rowIndex: selection.anchor } as MenuTarget)
          : null);
    if (!active) {
      return;
    }
    if (!target && selection?.kind === 'row') {
      void navigator.clipboard.writeText(rowsToTsv(draft, selection.rowIndexes));
      return;
    }
    const text =
      active.kind === 'column'
        ? columnToTsv(draft, active.columnIndex)
        : active.kind === 'row'
          ? rowToTsv(draft, active.rowIndex)
          : cellToTsv(draft, active.rowIndex, active.columnIndex);
    void navigator.clipboard.writeText(text);
  };

  const pasteAt = (row: number, col: number) => {
    void navigator.clipboard.readText().then((text) => {
      if (!text) {
        return;
      }
      setDraft((current) => pasteTsv(current, row, col, text));
    });
  };

  const pasteSelection = (target?: MenuTarget) => {
    const active = target ?? null;
    if (active?.kind === 'column') {
      pasteAt(0, active.columnIndex);
      return;
    }
    if (active?.kind === 'row') {
      pasteAt(active.rowIndex, 0);
      return;
    }
    if (active?.kind === 'cell') {
      pasteAt(active.rowIndex, active.columnIndex);
      return;
    }
    if (selection?.kind === 'column') {
      pasteAt(0, selection.columnIndex);
      return;
    }
    if (selection?.kind === 'row') {
      pasteAt(Math.min(...selection.rowIndexes), 0);
      return;
    }
    pasteAt(anchorCell.row, anchorCell.col);
  };

  const selectRow = (rowIndex: number, shiftKey: boolean) => {
    setSelection((current) => {
      if (shiftKey && current?.kind === 'row') {
        return {
          kind: 'row',
          anchor: current.anchor,
          rowIndexes: rangeIndexes(current.anchor, rowIndex),
        };
      }
      return { kind: 'row', rowIndexes: [rowIndex], anchor: rowIndex };
    });
  };

  const clearSelectionData = () => {
    if (selection?.kind === 'row') {
      setDraft((current) => clearRows(current, selection.rowIndexes));
      return true;
    }
    if (selection?.kind === 'column') {
      setDraft((current) => clearColumn(current, selection.columnIndex));
      return true;
    }
    return false;
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (menu) {
          setMenu(null);
          setOpenSubmenu(null);
          return;
        }
        onCancel();
        return;
      }

      const target = event.target;
      const inEditableField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable);

      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        if (inEditableField) {
          return;
        }
        if (clearSelectionData()) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }

      const meta = event.metaKey || event.ctrlKey;
      if (!meta) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key !== 'c' && key !== 'v') {
        return;
      }

      // Always keep canvas page shortcuts from seeing copy/paste while this modal is open.
      event.stopPropagation();

      if (inEditableField) {
        // Native input paste/copy; do not run table selection paste.
        return;
      }

      event.preventDefault();
      if (key === 'c') {
        copySelection();
      } else {
        pasteSelection();
      }
    };

    // Capture so CanvasPage's bubble listener never receives these keys.
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
    // Re-bind each render so copy/paste see latest draft/selection (same as prior listener).
  });

  useEffect(() => {
    if (!menu) {
      return;
    }
    const handlePointer = (event: globalThis.MouseEvent) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      setMenu(null);
      setOpenSubmenu(null);
    };
    document.addEventListener('mousedown', handlePointer);
    return () => document.removeEventListener('mousedown', handlePointer);
  }, [menu]);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) {
      setMenuStyle(null);
      return;
    }
    const viewportHeight =
      window.visualViewport?.height ?? document.documentElement.clientHeight;
    setMenuStyle(
      getLeftAnchoredContextMenuPosition(menu.x, menu.y, {
        menuHeight: menuRef.current.offsetHeight,
        viewportHeight,
      }),
    );
  }, [menu, openSubmenu]);

  const openMenu = (event: MouseEvent, target: MenuTarget) => {
    event.preventDefault();
    event.stopPropagation();
    if (target.kind === 'column') {
      setSelection({ kind: 'column', columnIndex: target.columnIndex });
    } else if (target.kind === 'row') {
      setSelection((current) => {
        if (current?.kind === 'row' && current.rowIndexes.includes(target.rowIndex)) {
          return current;
        }
        return {
          kind: 'row',
          rowIndexes: [target.rowIndex],
          anchor: target.rowIndex,
        };
      });
    } else {
      setSelection(null);
      setAnchorCell({ row: target.rowIndex, col: target.columnIndex });
    }
    setOpenSubmenu(null);
    const nextMenu = { x: event.clientX, y: event.clientY, target };
    setMenuStyle(getLeftAnchoredContextMenuPosition(nextMenu.x, nextMenu.y));
    setMenu(nextMenu);
  };

  const applyMenu = (action: () => void) => {
    action();
    setMenu(null);
    setOpenSubmenu(null);
  };

  const insertDraftColumn = (columnIndex: number, position: 'before' | 'after') => {
    if (fixedColumns || (position === 'before' && columnIndex === 0)) {
      return;
    }
    setDraft((current) => insertColumn(current, columnIndex, position));
    setSelection({
      kind: 'column',
      columnIndex: position === 'before' ? columnIndex : columnIndex + 1,
    });
  };

  const deleteDraftColumn = (columnIndex: number) => {
    if (fixedColumns || !canDeleteColumn(draft, columnIndex)) {
      return;
    }
    setDraft((current) => deleteColumns(current, [columnIndex]));
    setSelection({ kind: 'column', columnIndex: Math.max(0, columnIndex - 1) });
  };

  const insertDraftRow = (rowIndex: number, position: 'above' | 'below') => {
    if (fixedRows) {
      return;
    }
    setDraft((current) => insertRow(current, rowIndex, position));
  };

  const deleteDraftRows = (rowIndexes: number[]) => {
    if (
      fixedRows ||
      !canDeleteRow(draft) ||
      rowIndexes.length >= draft.rows.length
    ) {
      return;
    }
    const sorted = [...rowIndexes].sort((left, right) => right - left);
    setDraft((current) => {
      let next = current;
      for (const index of sorted) {
        next = deleteRow(next, index);
      }
      return next;
    });
    setSelection(null);
  };

  const setColorInDraft = (target: MenuTarget, color: string | null) => {
    setDraft((current) => {
      if (target.kind === 'column') {
        return setColumnColor(current, target.columnIndex, color);
      }
      if (target.kind === 'row') {
        return setRowColor(current, target.rowIndex, color);
      }
      return setCellColor(current, target.rowIndex, target.columnIndex, color);
    });
  };

  const applyColor = (target: MenuTarget, color: string | null) => {
    applyMenu(() => setColorInDraft(target, color));
  };

  const colorForTarget = (target: MenuTarget): string | null => {
    if (target.kind === 'column') {
      return draft.columns[target.columnIndex]?.color ?? null;
    }
    if (target.kind === 'row') {
      return draft.rows[target.rowIndex]?.color ?? null;
    }
    return draft.rows[target.rowIndex]?.cellColors[target.columnIndex] ?? null;
  };

  const openColorPicker = (target: MenuTarget) => {
    if (!menu) {
      return;
    }
    setColorPicker({ target, x: menu.x, y: menu.y });
    setMenu(null);
    setOpenSubmenu(null);
  };

  const menuItem = (
    label: ReactNode,
    onClick: () => void,
    options: { disabled?: boolean; shortcut?: string } = {},
  ) => (
    <button
      className={styles.menuItem}
      disabled={options.disabled}
      onClick={onClick}
      role="menuitem"
      type="button"
    >
      <span>{label}</span>
      {options.shortcut ? <kbd>{options.shortcut}</kbd> : null}
    </button>
  );

  const renderColumnMenu = (columnIndex: number) => {
    const target: MenuTarget = { kind: 'column', columnIndex };
    const isCategory = columnIndex === 0;
    return (
      <>
        {menuItem('Copy', () => applyMenu(() => copySelection(target)), {
          shortcut: `${modKey}C`,
        })}
        {menuItem('Paste', () => applyMenu(() => pasteSelection(target)), {
          shortcut: `${modKey}V`,
        })}
        {menuItem('Clear column', () =>
          applyMenu(() => setDraft((current) => clearColumn(current, columnIndex))),
        )}
        <div className={styles.menuDivider} />
        {hideTableColors
          ? null
          : menuItem(
              <>
                <ColorMenuIcon />
                Column color
              </>,
              () => openColorPicker(target),
              { disabled: isCategory || fixedColumns },
            )}
        {hideTableColors
          ? null
          : menuItem('Clear color', () => applyColor(target, null), {
              disabled: isCategory || fixedColumns || colorForTarget(target) === null,
            })}
        <div className={styles.submenu}>
          {menuItem(
            <>
              <span className={styles.formatHint}>abc</span>
              Set column format
            </>,
            () => setOpenSubmenu((open) => (open === 'format' ? null : 'format')),
            { disabled: isCategory || fixedColumns },
          )}
          {openSubmenu === 'format' && !isCategory && !fixedColumns ? (
            <div className={styles.submenuPanel}>
              {(['text', 'number'] as ColumnFormat[]).map((format) => (
                <button
                  className={styles.menuItem}
                  key={format}
                  onClick={() =>
                    applyMenu(() =>
                      setDraft((current) => setColumnFormat(current, columnIndex, format)),
                    )
                  }
                  type="button"
                >
                  {format === 'text' ? 'Text' : 'Number'}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className={styles.menuDivider} />
        {menuItem(
          'Insert column left',
          () => applyMenu(() => insertDraftColumn(columnIndex, 'before')),
          { disabled: isCategory || fixedColumns },
        )}
        {menuItem(
          'Insert column right',
          () => applyMenu(() => insertDraftColumn(columnIndex, 'after')),
          { disabled: fixedColumns },
        )}
        {menuItem(
          'Delete column',
          () => applyMenu(() => deleteDraftColumn(columnIndex)),
          { disabled: fixedColumns || !canDeleteColumn(draft, columnIndex) },
        )}
        <div className={styles.menuDivider} />
        {menuItem('Sort A → Z', () =>
          applyMenu(() => setDraft((current) => sortByColumn(current, columnIndex, 'asc'))),
        )}
        {menuItem('Sort Z → A', () =>
          applyMenu(() => setDraft((current) => sortByColumn(current, columnIndex, 'desc'))),
        )}
      </>
    );
  };

  const renderRowMenu = (rowIndex: number) => {
    const target: MenuTarget = { kind: 'row', rowIndex };
    const selectedRows =
      selection?.kind === 'row' && selection.rowIndexes.includes(rowIndex)
        ? selection.rowIndexes
        : [rowIndex];
    const multi = selectedRows.length > 1;
    return (
      <>
        {menuItem(
          'Copy',
          () =>
            applyMenu(() => {
              void navigator.clipboard.writeText(rowsToTsv(draft, selectedRows));
            }),
          {
            shortcut: `${modKey}C`,
          },
        )}
        {menuItem('Paste', () => applyMenu(() => pasteSelection(target)), {
          shortcut: `${modKey}V`,
        })}
        {menuItem(
          multi ? `Clear ${selectedRows.length} rows` : 'Clear row',
          () =>
            applyMenu(() =>
              setDraft((current) => clearRows(current, selectedRows)),
            ),
        )}
        {hideTableColors ? null : (
          <>
            <div className={styles.menuDivider} />
            {menuItem(
              <>
                <ColorMenuIcon />
                Row color
              </>,
              () => openColorPicker(target),
              { disabled: multi },
            )}
            {menuItem('Clear color', () => applyColor(target, null), {
              disabled: multi || colorForTarget(target) === null,
            })}
          </>
        )}
        <div className={styles.menuDivider} />
        {menuItem(
          'Insert row above',
          () => applyMenu(() => insertDraftRow(rowIndex, 'above')),
          { disabled: fixedRows },
        )}
        {menuItem(
          'Insert row below',
          () => applyMenu(() => insertDraftRow(rowIndex, 'below')),
          { disabled: fixedRows },
        )}
        {menuItem(
          multi ? `Delete ${selectedRows.length} rows` : 'Delete row',
          () => applyMenu(() => deleteDraftRows(selectedRows)),
          {
            disabled:
              fixedRows ||
              !canDeleteRow(draft) ||
              selectedRows.length >= draft.rows.length,
          },
        )}
      </>
    );
  };

  const renderCellMenu = (rowIndex: number, columnIndex: number) => {
    const target: MenuTarget = { kind: 'cell', rowIndex, columnIndex };
    const isCategory = columnIndex === 0;
    /** Edge-list text columns cannot carry cell color; value column can (edge color). */
    const cellColorDisabled =
      hideTableColors ||
      isCategory ||
      (relationshipEdges && columnIndex < 2) ||
      mapLines;
    const isMarked = draft.rows[rowIndex]?.markPoints[columnIndex] ?? false;
    return (
      <>
        {menuItem('Copy', () => applyMenu(() => copySelection(target)), {
          shortcut: `${modKey}C`,
        })}
        {menuItem('Paste', () => applyMenu(() => pasteSelection(target)), {
          shortcut: `${modKey}V`,
        })}
        {menuItem('Clear cell', () =>
          applyMenu(() => setDraft((current) => setCell(current, rowIndex, columnIndex, ''))),
        )}
        {(lineFamily && !isCategory) || !hideTableColors ? (
          <>
            <div className={styles.menuDivider} />
            {lineFamily && !isCategory
              ? menuItem(
                  <>
                    <MarkPointMenuIcon />
                    Mark point
                  </>,
                  () =>
                    applyMenu(() =>
                      setDraft((current) =>
                        setCellMarkPoint(current, rowIndex, columnIndex, !isMarked),
                      ),
                    ),
                  { shortcut: isMarked ? '✓' : undefined },
                )
              : null}
            {hideTableColors ? null : (
              <>
                {menuItem(
                  <>
                    <ColorMenuIcon />
                    Cell color
                  </>,
                  () => openColorPicker(target),
                  { disabled: cellColorDisabled },
                )}
                {menuItem('Clear color', () => applyColor(target, null), {
                  disabled: cellColorDisabled || colorForTarget(target) === null,
                })}
              </>
            )}
          </>
        ) : null}
        <div className={styles.menuDivider} />
        {menuItem(
          'Insert row above',
          () => applyMenu(() => insertDraftRow(rowIndex, 'above')),
          { disabled: fixedRows },
        )}
        {menuItem(
          'Insert row below',
          () => applyMenu(() => insertDraftRow(rowIndex, 'below')),
          { disabled: fixedRows },
        )}
        {menuItem(
          'Delete row',
          () => applyMenu(() => deleteDraftRows([rowIndex])),
          { disabled: fixedRows || !canDeleteRow(draft) },
        )}
      </>
    );
  };

  const isColumnSelected = (columnIndex: number) =>
    selection?.kind === 'column' && selection.columnIndex === columnIndex;
  const isRowSelected = (rowIndex: number) =>
    selection?.kind === 'row' && selection.rowIndexes.includes(rowIndex);

  const rowDotColor = (rowIndex: number): string | null => {
    if (hideTableColors) {
      return null;
    }
    const explicit = draft.rows[rowIndex]?.color;
    if (explicit) {
      return explicit;
    }
    if (singleValue) {
      return element.palette[rowIndex % element.palette.length] ?? null;
    }
    return null;
  };

  return createPortal(
    <div className={styles.backdrop} onClick={onCancel} role="presentation">
      <section
        aria-labelledby="chart-data-table-title"
        aria-modal="true"
        className={styles.modal}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className={styles.header}>
          <h2 id="chart-data-table-title">Edit Data Table</h2>
          <div className={styles.headerActions}>
            <button className={styles.cancelBtn} onClick={onCancel} type="button">
              Cancel
            </button>
            <button className={styles.doneBtn} onClick={commit} type="button">
              Done
            </button>
          </div>
        </header>

        <div className={styles.body}>
          <aside className={styles.sidePanel}>
            <label className={styles.typeSwitcher}>
              <span className={styles.typeSwitcherIcon} aria-hidden="true">
                <svg fill="none" height="16" viewBox="0 0 16 16" width="16">
                  <path
                    d="M2 3h12M4.5 8h7M6.5 13h3"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </span>
              <select
                aria-label="Chart type"
                onChange={(event) => changeChartType(event.target.value as ChartKind)}
                value={chartType}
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

            <div className={styles.preview}>
              <EChartPreview chart={previewElement} compact />
            </div>

            <div className={styles.settings}>
              <p className={styles.settingsTitle}>Chart Settings</p>
              <ChartSettingsFields
                brandFonts={brandFonts}
                categoryLabel={draft.columns[0]?.name ?? 'Category'}
                chartSettings={chartSettings}
                chartType={chartType}
                countries={countries}
                labelSeriesIndex={effectiveLabelIndex}
                mapScope={resolvedMapScope}
                onChange={(patch) => {
                  if (patch.title !== undefined) {
                    setTitle(patch.title);
                  }
                  if (patch.chartSettings) {
                    setChartSettings(patch.chartSettings);
                  }
                  if (patch.labelSeriesIndex !== undefined) {
                    setLabelSeriesIndex(patch.labelSeriesIndex);
                  }
                  if (patch.valueSeriesIndex !== undefined) {
                    setValueSeriesIndex(patch.valueSeriesIndex);
                  }
                  if (patch.mapScope) {
                    setMapScopeState(resolveMapScope(patch.mapScope));
                  }
                }}
                seriesOptions={seriesOptions}
                sunburstHierarchy={sunburstHierarchy}
                title={title}
                valueSeriesIndex={effectiveValueIndex}
                variant="modal"
              />
            </div>
          </aside>

          <div className={styles.gridArea}>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th className={styles.rowNum} scope="col" />
                    {draft.columns.map((column, columnIndex) => (
                      <th
                        className={`${styles.typeHeader} ${
                          isColumnSelected(columnIndex) ? styles.typeHeaderSelected : ''
                        }`}
                        key={`${column.id}-type`}
                        onClick={() =>
                          setSelection({ kind: 'column', columnIndex })
                        }
                        onContextMenu={(event) =>
                          openMenu(event, { kind: 'column', columnIndex })
                        }
                        scope="col"
                      >
                        <span
                          className={`${styles.columnControls} ${
                            columnIndex === 0 ? styles.categoryColumnControls : ''
                          }`}
                        >
                          {columnIndex > 0 ? (
                            <button
                              aria-label={`Insert column left of ${column.name}`}
                              className={styles.tableControl}
                              disabled={fixedColumns}
                              onClick={(event) => {
                                event.stopPropagation();
                                insertDraftColumn(columnIndex, 'before');
                              }}
                              type="button"
                            >
                              +
                            </button>
                          ) : (
                            <span className={styles.controlSpacer} />
                          )}
                          <span className={styles.typeHeaderInner}>
                            {column.format === 'text' ? 'abc' : '123'}
                            {!hideTableColors && column.color ? (
                              <span
                                className={styles.colorDot}
                                style={{ background: column.color }}
                              />
                            ) : null}
                            {columnIndex > 0 ? (
                              <button
                                aria-label={`Delete column ${column.name}`}
                                className={`${styles.tableControl} ${styles.deleteControl}`}
                                disabled={
                                  fixedColumns || !canDeleteColumn(draft, columnIndex)
                                }
                                onClick={(event) => {
                                  event.stopPropagation();
                                  deleteDraftColumn(columnIndex);
                                }}
                                type="button"
                              >
                                −
                              </button>
                            ) : null}
                          </span>
                          <button
                            aria-label={`Insert column right of ${column.name}`}
                            className={styles.tableControl}
                            disabled={fixedColumns}
                            onClick={(event) => {
                              event.stopPropagation();
                              insertDraftColumn(columnIndex, 'after');
                            }}
                            type="button"
                          >
                            +
                          </button>
                        </span>
                      </th>
                    ))}
                  </tr>
                  <tr>
                    <th className={styles.rowNum} scope="col">
                      <span className={styles.rowControls}>
                        <span className={styles.controlSpacer} />
                        <span>1</span>
                        <button
                          aria-label="Insert row below title"
                          className={styles.tableControl}
                          disabled={fixedRows}
                          onClick={() => insertDraftRow(0, 'above')}
                          type="button"
                        >
                          +
                        </button>
                      </span>
                    </th>
                    {draft.columns.map((column, columnIndex) => (
                      <th
                        className={`${styles.headerCell} ${
                          isColumnSelected(columnIndex) ? styles.selectedCol : ''
                        }`}
                        key={`${column.id}-name`}
                        onClick={() => setSelection({ kind: 'column', columnIndex })}
                        onContextMenu={(event) =>
                          openMenu(event, { kind: 'column', columnIndex })
                        }
                        scope="col"
                      >
                        {fixedColumns ? (
                          <span className={styles.headerLabel}>{column.name}</span>
                        ) : (
                          <input
                            aria-label={`Column ${columnIndex + 1} name`}
                            onChange={(event) =>
                              setDraft((current) =>
                                setColumnName(current, columnIndex, event.target.value),
                              )
                            }
                            onFocus={(event) => event.currentTarget.select()}
                            value={column.name}
                          />
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {draft.rows.map((row, rowIndex) => (
                    <tr key={`row-${rowIndex}`}>
                      <th
                        className={`${styles.rowNum} ${styles.rowHandle} ${
                          isRowSelected(rowIndex) ? styles.rowNumSelected : ''
                        }`}
                        onClick={(event) => selectRow(rowIndex, event.shiftKey)}
                        onContextMenu={(event) =>
                          openMenu(event, { kind: 'row', rowIndex })
                        }
                        scope="row"
                      >
                        <span className={styles.rowControls}>
                          <button
                            aria-label={`Delete row ${rowIndex + 2}`}
                            className={`${styles.tableControl} ${styles.deleteControl}`}
                            disabled={fixedRows || !canDeleteRow(draft)}
                            onClick={(event) => {
                              event.stopPropagation();
                              deleteDraftRows([rowIndex]);
                            }}
                            type="button"
                          >
                            −
                          </button>
                          <span className={styles.rowNumInner}>
                            {rowDotColor(rowIndex) ? (
                              <span
                                className={styles.colorDot}
                                style={{ background: rowDotColor(rowIndex) ?? undefined }}
                              />
                            ) : null}
                            {rowIndex + 2}
                          </span>
                          <button
                            aria-label={`Insert row below ${rowIndex + 2}`}
                            className={styles.tableControl}
                            disabled={fixedRows}
                            onClick={(event) => {
                              event.stopPropagation();
                              insertDraftRow(rowIndex, 'below');
                            }}
                            type="button"
                          >
                            +
                          </button>
                        </span>
                      </th>
                      {row.cells.map((cell, columnIndex) => {
                        const cellColor = hideTableColors
                          ? null
                          : row.cellColors[columnIndex];
                        const isMarked =
                          lineFamily && columnIndex > 0 && (row.markPoints[columnIndex] ?? false);
                        return (
                          <td
                            className={`${styles.dataCell} ${
                              isColumnSelected(columnIndex) || isRowSelected(rowIndex)
                                ? styles.selectedCol
                                : ''
                            }`}
                            key={`${draft.columns[columnIndex]?.id ?? columnIndex}-${rowIndex}`}
                            onClick={() => {
                              setSelection(null);
                              setAnchorCell({ row: rowIndex, col: columnIndex });
                            }}
                            onContextMenu={(event) =>
                              openMenu(event, { kind: 'cell', rowIndex, columnIndex })
                            }
                            style={
                              cellColor
                                ? { background: hexToTint(cellColor) }
                                : undefined
                            }
                          >
                            {mapChart && (mapLines || columnIndex === 0) ? (
                              <PlaceCombobox
                                mapScope={resolvedMapScope}
                                onChange={(next) =>
                                  setDraft((current) =>
                                    setCell(current, rowIndex, columnIndex, next),
                                  )
                                }
                                value={cell}
                              />
                            ) : (
                              <input
                                aria-label={`Row ${rowIndex + 1} column ${columnIndex + 1}`}
                                onChange={(event) =>
                                  setDraft((current) =>
                                    setCell(current, rowIndex, columnIndex, event.target.value),
                                  )
                                }
                                onFocus={(event) => {
                                  setSelection(null);
                                  setAnchorCell({ row: rowIndex, col: columnIndex });
                                  event.currentTarget.select();
                                }}
                                value={cell}
                              />
                            )}
                            {isMarked ? (
                              <span
                                aria-label="Marked point"
                                className={styles.markDot}
                                title="Mark point"
                              />
                            ) : null}
                            {cellColor ? (
                              <span
                                className={`${styles.colorDot} ${styles.cellColorDot}`}
                                style={{ background: cellColor }}
                              />
                            ) : null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {tableTipDismissed ? null : (
              <div className={styles.tableTip} role="note">
                <Info aria-hidden className={styles.tableTipIcon} size={16} strokeWidth={2} />
                <div className={styles.tableTipBody}>
                  <p className={styles.tableTipTitle}>Tips</p>
                  <ol className={styles.tableTipList}>
                    {hideTableColors ? null : (
                      <li>Right-click a row or column header to set its color.</li>
                    )}
                    <li>
                      Shift-click row numbers to multi-select. Delete/Backspace clears selected
                      rows or columns.
                    </li>
                    <li>Copy from Excel, select a row or column, then paste.</li>
                  </ol>
                </div>
                <button
                  className={styles.tableTipDismiss}
                  onClick={() => {
                    writeTableTipDismissed();
                    setTableTipDismissed(true);
                  }}
                  type="button"
                >
                  Got it
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {menu ? (
        <div
          className={styles.menu}
          onClick={(event) => event.stopPropagation()}
          ref={menuRef}
          role="menu"
          style={menuStyle ?? getLeftAnchoredContextMenuPosition(menu.x, menu.y)}
        >
          {menu.target.kind === 'column'
            ? renderColumnMenu(menu.target.columnIndex)
            : menu.target.kind === 'row'
              ? renderRowMenu(menu.target.rowIndex)
              : renderCellMenu(menu.target.rowIndex, menu.target.columnIndex)}
        </div>
      ) : null}

      {colorPicker ? (
        <div onClick={(event) => event.stopPropagation()} role="presentation">
          <ColorPickerPopover
            allowClear
            allowGradient
            anchorPoint={{ x: colorPicker.x, y: colorPicker.y }}
            hideTrigger
            label="Color"
            onChange={(value) => {
              const next = value === 'transparent' ? null : value;
              setColorInDraft(colorPicker.target, next);
              if (next === null) {
                setColorPicker(null);
              }
            }}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setColorPicker(null);
              }
            }}
            open
            placeholder={colorForTarget(colorPicker.target) === null}
            value={colorForTarget(colorPicker.target) ?? '#4285f4'}
          />
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
