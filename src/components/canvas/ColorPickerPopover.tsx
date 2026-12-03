import { Palette, Pipette, Plus, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { canvasColorPaletteGroups, createDefaultGradient, buildGradientCss, isGradientValue, parseGradientCss } from '../../lib/colorPalettes';
import type { GradientType, GradientValue } from '../../lib/colorPalettes';
import { clamp, hexToHsv, hsvToHex, isValidHex, normalizeHex } from '../../lib/colorUtils';
import type { HsvColor } from '../../lib/colorUtils';
import { useBrandPickerColors } from './brandPickerColors';
import styles from './ColorPickerPopover.module.css';

type Mode = 'solid' | 'gradient';

type ColorPickerPopoverProps = {
  allowClear?: boolean;
  allowGradient?: boolean;
  /** Anchor point when the trigger is hidden (e.g. opened from a context menu). */
  anchorPoint?: { x: number; y: number };
  compact?: boolean;
  disabled?: boolean;
  /** Hide the swatch trigger; requires controlled `open` + `anchorPoint`. */
  hideTrigger?: boolean;
  label: string;
  onChange: (value: string) => void;
  /** Called for a discrete palette choice, unlike live drag updates from the color field. */
  onCommit?: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
  /** Controlled open state. Omit for uncontrolled. */
  open?: boolean;
  /** Show a neutral "no color chosen yet" icon instead of the current value swatch. */
  placeholder?: boolean;
  /** Icon for the placeholder trigger. `plus` reads as "add a color". */
  placeholderIcon?: 'palette' | 'plus';
  /** Extra class for the trigger so hosts can size it like their own swatches. */
  triggerClassName?: string;
  value: string;
};

function safeSolidColor(value: string): string {
  return isValidHex(value) ? normalizeHex(value) : '#ffffff';
}

function isEyeDropperSupported(): boolean {
  return typeof window !== 'undefined' && 'EyeDropper' in window;
}

type EyeDropperResult = { sRGBHex: string };
type EyeDropperCtor = new () => { open: () => Promise<EyeDropperResult> };

const PANEL_WIDTH = 288;
const VIEWPORT_MARGIN = 24;
const MIN_TOP = 48;

function getViewportSize() {
  return {
    width: window.visualViewport?.width ?? document.documentElement.clientWidth,
    height: window.visualViewport?.height ?? document.documentElement.clientHeight,
  };
}

function computePanelPosition(
  triggerRect: DOMRect,
  panelSize: { width: number; height: number },
) {
  const { width: panelWidth, height: panelHeight } = panelSize;
  const { width: viewportWidth, height: viewportHeight } = getViewportSize();

  let left = triggerRect.left;
  if (left + panelWidth > viewportWidth - VIEWPORT_MARGIN) {
    left = triggerRect.right - panelWidth;
  }
  if (left + panelWidth > viewportWidth - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, viewportWidth - panelWidth - VIEWPORT_MARGIN);
  }
  left = Math.max(VIEWPORT_MARGIN, left);

  let top = triggerRect.bottom + 12;
  if (top + panelHeight > viewportHeight - VIEWPORT_MARGIN) {
    top = Math.max(MIN_TOP, triggerRect.top - panelHeight - 12);
  }
  top = Math.max(MIN_TOP, top);

  return { top, left };
}

function useDrag(onMove: (ratioX: number, ratioY: number) => void) {
  return (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const update = (clientX: number, clientY: number) => {
      const rect = target.getBoundingClientRect();
      const x = clamp((clientX - rect.left) / rect.width, 0, 1);
      const y = clamp((clientY - rect.top) / rect.height, 0, 1);
      onMove(x, y);
    };
    update(event.clientX, event.clientY);

    const handleMove = (moveEvent: PointerEvent) => update(moveEvent.clientX, moveEvent.clientY);
    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };
}

export function ColorPickerPopover({
  allowClear = false,
  allowGradient = true,
  anchorPoint,
  compact = false,
  disabled = false,
  hideTrigger = false,
  label,
  onChange,
  onCommit,
  onOpenChange,
  open: openProp,
  placeholder = false,
  placeholderIcon = 'palette',
  triggerClassName,
  value,
}: ColorPickerPopoverProps) {
  const brandColors = useBrandPickerColors();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : uncontrolledOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(open) : next;
    if (!isControlled) {
      setUncontrolledOpen(resolved);
    }
    onOpenChange?.(resolved);
  };
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<Mode>(() => (isGradientValue(value) ? 'gradient' : 'solid'));
  const [solidColor, setSolidColor] = useState(() => safeSolidColor(value));
  const [gradient, setGradient] = useState<GradientValue>(
    () => parseGradientCss(value) ?? createDefaultGradient(safeSolidColor(value)),
  );
  const [activeStopIndex, setActiveStopIndex] = useState(0);

  const activeColor =
    mode === 'solid' ? solidColor : gradient.stops[activeStopIndex]?.color ?? gradient.stops[0]?.color ?? '#ffffff';

  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(safeSolidColor(activeColor)));
  const [hexDraft, setHexDraft] = useState(activeColor);
  const [eyeDropperActive, setEyeDropperActive] = useState(false);
  const eyeDropperSupported = isEyeDropperSupported();

  useEffect(() => {
    if (!open) {
      return;
    }
    const gradientParsed = parseGradientCss(value);
    if (gradientParsed && allowGradient) {
      setMode('gradient');
      setGradient(gradientParsed);
      setActiveStopIndex(0);
    } else {
      setMode('solid');
      setSolidColor(
        gradientParsed
          ? safeSolidColor(gradientParsed.stops[0]?.color ?? '#ffffff')
          : safeSolidColor(value),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, allowGradient]);

  useEffect(() => {
    setHsv(hexToHsv(safeSolidColor(activeColor)));
    setHexDraft(activeColor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activeStopIndex]);

  useEffect(() => {
    setHexDraft(activeColor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeColor]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    const updatePosition = () => {
      const triggerRect =
        triggerRef.current?.getBoundingClientRect() ??
        (anchorPoint
          ? new DOMRect(anchorPoint.x, anchorPoint.y, 0, 0)
          : null);
      if (!triggerRect) {
        return;
      }
      const panelRect = panelRef.current?.getBoundingClientRect();
      const panelSize = {
        width: panelRect?.width ?? PANEL_WIDTH,
        height: panelRect?.height ?? 520,
      };
      setPosition(computePanelPosition(triggerRect, panelSize));
    };

    updatePosition();

    const panelElement = panelRef.current;
    const resizeObserver =
      panelElement && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updatePosition)
        : null;
    if (panelElement) {
      resizeObserver?.observe(panelElement);
    }

    window.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    document.addEventListener('scroll', updatePosition, true);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
      document.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, mode, anchorPoint?.x, anchorPoint?.y]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const applyColor = (nextColor: string, options?: { skipHsvSync?: boolean }) => {
    if (mode === 'solid') {
      setSolidColor(nextColor);
      onChange(nextColor);
    } else {
      setGradient((prev) => {
        const nextStops = prev.stops.map((stop, index) =>
          index === activeStopIndex ? { ...stop, color: nextColor } : stop,
        );
        const next = { ...prev, stops: nextStops };
        onChange(buildGradientCss(next));
        return next;
      });
    }
    if (!options?.skipHsvSync && isValidHex(nextColor)) {
      setHsv(hexToHsv(nextColor));
    }
  };

  const handleModeChange = (nextMode: Mode) => {
    setMode(nextMode);
    setActiveStopIndex(0);
    if (nextMode === 'solid') {
      onChange(solidColor);
    } else {
      onChange(buildGradientCss(gradient));
    }
  };

  const handleHexChange = (raw: string) => {
    setHexDraft(raw);
    if (isValidHex(raw)) {
      applyColor(normalizeHex(raw));
    }
  };

  const handleHexBlur = () => {
    if (!isValidHex(hexDraft)) {
      setHexDraft(activeColor);
    }
  };

  const handleSvDrag = useDrag((ratioX, ratioY) => {
    const nextHsv = { h: hsv.h, s: ratioX, v: 1 - ratioY };
    setHsv(nextHsv);
    applyColor(hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v), { skipHsvSync: true });
  });

  const handleHueDrag = useDrag((ratioX) => {
    const nextHsv = { ...hsv, h: ratioX * 360 };
    setHsv(nextHsv);
    applyColor(hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v), { skipHsvSync: true });
  });

  const setGradientType = (type: GradientType) => {
    setGradient((prev) => {
      const next = { ...prev, type };
      onChange(buildGradientCss(next));
      return next;
    });
  };

  const setGradientAngle = (angle: number) => {
    setGradient((prev) => {
      const next = { ...prev, angle };
      onChange(buildGradientCss(next));
      return next;
    });
  };

  const updateStopOffset = (index: number, offset: number) => {
    setGradient((prev) => {
      const nextStops = prev.stops.map((stop, i) =>
        i === index ? { ...stop, offset: clamp(offset, 0, 100) } : stop,
      );
      const next = { ...prev, stops: nextStops };
      onChange(buildGradientCss(next));
      return next;
    });
  };

  const addStop = () => {
    setGradient((prev) => {
      const sorted = [...prev.stops].sort((a, b) => a.offset - b.offset);
      let gapStart = 0;
      let gapEnd = 100;
      let widestGap = -1;
      for (let i = 0; i < sorted.length - 1; i += 1) {
        const gap = sorted[i + 1].offset - sorted[i].offset;
        if (gap > widestGap) {
          widestGap = gap;
          gapStart = sorted[i].offset;
          gapEnd = sorted[i + 1].offset;
        }
      }
      const offset = Math.round((gapStart + gapEnd) / 2);
      const newStop = { id: `stop-${Date.now()}`, color: sorted[0]?.color ?? '#ffffff', offset };
      const nextStops = [...prev.stops, newStop];
      const next = { ...prev, stops: nextStops };
      onChange(buildGradientCss(next));
      setActiveStopIndex(nextStops.length - 1);
      return next;
    });
  };

  const removeStop = (index: number) => {
    setGradient((prev) => {
      if (prev.stops.length <= 2) {
        return prev;
      }
      const nextStops = prev.stops.filter((_, i) => i !== index);
      const next = { ...prev, stops: nextStops };
      onChange(buildGradientCss(next));
      return next;
    });
    setActiveStopIndex((index_) => Math.max(0, index_ >= index ? index_ - 1 : index_));
  };

  const handlePaletteColorClick = (color: string) => {
    applyColor(color);
    onCommit?.(color);
    if (onCommit) {
      setOpen(false);
    }
  };

  const handleEyeDropper = async () => {
    if (!eyeDropperSupported) {
      return;
    }

    setEyeDropperActive(true);
    try {
      const EyeDropperClass = (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper;
      const eyeDropper = new EyeDropperClass();
      const result = await eyeDropper.open();
      applyColor(normalizeHex(result.sRGBHex));
    } catch {
      // User cancelled or picker aborted.
    } finally {
      setEyeDropperActive(false);
    }
  };

  return (
    <div className={styles.wrapper}>
      {hideTrigger ? null : (
        <button
          aria-label={label}
          className={`${styles.trigger} ${compact ? styles.compact : ''} ${placeholder ? styles.triggerPlaceholder : styles.checker} ${
            open ? styles.open : ''
          } ${triggerClassName ?? ''}`}
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          ref={triggerRef}
          type="button"
        >
          {placeholder ? (
            placeholderIcon === 'plus' ? (
              <Plus className={styles.triggerPlaceholderIcon} size={compact ? 12 : 16} />
            ) : (
              <Palette className={styles.triggerPlaceholderIcon} size={compact ? 12 : 16} />
            )
          ) : (
            <span
              className={styles.checkerFill}
              style={{
                background:
                  !allowGradient && isGradientValue(value)
                    ? parseGradientCss(value)?.stops[0]?.color ?? '#748094'
                    : value,
              }}
            />
          )}
        </button>
      )}

      {open
        ? createPortal(
            <div
              className={`${styles.panel} ${styles.checker}`}
              ref={panelRef}
              style={{ top: position.top, left: position.left }}
            >
              {allowGradient ? (
                <div className={styles.modeTabs}>
                  <button
                    className={`${styles.modeTab} ${mode === 'solid' ? styles.modeTabActive : ''}`}
                    onClick={() => handleModeChange('solid')}
                    type="button"
                  >
                    Solid
                  </button>
                  <button
                    className={`${styles.modeTab} ${mode === 'gradient' ? styles.modeTabActive : ''}`}
                    onClick={() => handleModeChange('gradient')}
                    type="button"
                  >
                    Gradient
                  </button>
                </div>
              ) : null}

              <div
                className={styles.svPanel}
                onPointerDown={handleSvDrag}
                style={{
                  background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h}, 100%, 50%))`,
                }}
              >
                <span
                  className={styles.svThumb}
                  style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
                />
              </div>

              <div className={styles.hueSlider} onPointerDown={handleHueDrag}>
                <span className={styles.hueThumb} style={{ left: `${(hsv.h / 360) * 100}%` }} />
              </div>

              <div className={styles.hexRow}>
                <span className={`${styles.hexPreview} ${styles.checker}`}>
                  <span className={styles.checkerFill} style={{ background: activeColor }} />
                </span>
                <input
                  className={styles.hexInput}
                  onBlur={handleHexBlur}
                  onChange={(event) => handleHexChange(event.target.value)}
                  placeholder="#ffffff"
                  spellCheck={false}
                  type="text"
                  value={hexDraft}
                />
                <button
                  aria-label="Eyedropper"
                  className={`${styles.eyeDropperButton} ${eyeDropperActive ? styles.eyeDropperButtonActive : ''}`}
                  disabled={!eyeDropperSupported}
                  onClick={() => void handleEyeDropper()}
                  title={eyeDropperSupported ? 'Pick color from screen' : 'Eyedropper is not supported in this browser'}
                  type="button"
                >
                  <Pipette size={16} />
                </button>
                {allowClear ? (
                  <button
                    className={styles.clearButton}
                    onClick={() => {
                      onChange('transparent');
                      setOpen(false);
                    }}
                    type="button"
                  >
                    No fill
                  </button>
                ) : null}
              </div>

              {mode === 'gradient' ? (
                <div className={styles.gradientSettings}>
                  <p className={styles.sectionLabel}>Gradient</p>
                  <div className={styles.gradientTypeRow}>
                    <button
                      className={`${styles.gradientTypeButton} ${
                        gradient.type === 'linear' ? styles.gradientTypeButtonActive : ''
                      }`}
                      onClick={() => setGradientType('linear')}
                      type="button"
                    >
                      Linear
                    </button>
                    <button
                      className={`${styles.gradientTypeButton} ${
                        gradient.type === 'radial' ? styles.gradientTypeButtonActive : ''
                      }`}
                      onClick={() => setGradientType('radial')}
                      type="button"
                    >
                      Radial
                    </button>
                  </div>

                  {gradient.type === 'linear' ? (
                    <label className={styles.angleRow}>
                      <span>Angle</span>
                      <input
                        max={360}
                        min={0}
                        onChange={(event) => setGradientAngle(Number(event.target.value))}
                        type="range"
                        value={gradient.angle}
                      />
                      <span className={styles.angleValue}>{gradient.angle}°</span>
                    </label>
                  ) : null}

                  <div className={styles.gradientPreviewBar} style={{ background: buildGradientCss(gradient) }} />

                  <div className={styles.stopsList}>
                    {gradient.stops.map((stop, index) => (
                      <div className={styles.stopRow} key={stop.id}>
                        <button
                          aria-label={`Color stop ${index + 1}`}
                          className={`${styles.stopSwatch} ${styles.checker} ${
                            index === activeStopIndex ? styles.stopSwatchActive : ''
                          }`}
                          onClick={() => setActiveStopIndex(index)}
                          type="button"
                        >
                          <span className={styles.checkerFill} style={{ background: stop.color }} />
                        </button>
                        <input
                          aria-label={`Color stop ${index + 1} position`}
                          className={styles.stopOffsetInput}
                          max={100}
                          min={0}
                          onChange={(event) => updateStopOffset(index, Number(event.target.value))}
                          type="number"
                          value={stop.offset}
                        />
                        {gradient.stops.length > 2 ? (
                          <button
                            aria-label={`Remove color stop ${index + 1}`}
                            className={styles.stopRemoveButton}
                            onClick={() => removeStop(index)}
                            type="button"
                          >
                            <X size={13} />
                          </button>
                        ) : null}
                      </div>
                    ))}
                    <button className={styles.addStopButton} onClick={addStop} type="button">
                      <Plus size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                      add
                    </button>
                  </div>
                </div>
              ) : null}

              {brandColors.length > 0 ? (
                <div className={styles.paletteSection}>
                  <p className={styles.sectionLabel}>Brand</p>
                  <div aria-label="Brand colors" className={styles.brandColorRow} role="listbox">
                    {brandColors.map((color) => (
                      <button
                        aria-label={color}
                        className={styles.brandColorSwatch}
                        key={color}
                        onClick={() => handlePaletteColorClick(color)}
                        style={{ background: color }}
                        title={color}
                        type="button"
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              <div className={styles.paletteSection}>
                <p className={styles.sectionLabel}>Palettes</p>
                <div className={styles.paletteList}>
                  {canvasColorPaletteGroups.map((group) => (
                    <div className={styles.paletteGroup} key={group.id}>
                      <span className={styles.paletteGroupName}>{group.name}</span>
                      <div aria-label={group.name} className={styles.paletteStrip} role="listbox">
                        {group.colors.map((color) => (
                          <button
                            aria-label={`${group.name} ${color}`}
                            className={styles.paletteSwatch}
                            key={color}
                            onClick={() => handlePaletteColorClick(color)}
                            style={{ background: color }}
                            title={color}
                            type="button"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
