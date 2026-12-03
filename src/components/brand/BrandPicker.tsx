import { Check, ChevronDown, Palette } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  computeAnchoredPopoverPosition,
  readViewportSize,
} from '../../lib/anchoredPopover';
import {
  appendUniqueBrandColors,
  type BrandSelection,
  type ResolvedBrand,
} from '../../lib/brandModel';
import styles from './BrandPicker.module.css';

const POPOVER_WIDTH = 292;
const SWATCH_LIMIT = 5;

type BrandTab = 'custom' | 'preset';

type BrandPickerProps = {
  className?: string;
  customBrands: ResolvedBrand[];
  disabled?: boolean;
  id?: string;
  onChange: (selection: BrandSelection | null) => void;
  placeholder?: string;
  presets: ResolvedBrand[];
  /** composer: chip aligned with the other Compose controls; panel: full-width field. */
  variant?: 'composer' | 'panel';
  value: BrandSelection | null;
};

function brandSwatches(brand: ResolvedBrand): string[] {
  return appendUniqueBrandColors(brand.brandColors, [
    ...(brand.textColor ? [brand.textColor] : []),
    ...(brand.shapeColor ? [brand.shapeColor] : []),
    ...brand.chartExtensionColors,
  ]).slice(0, SWATCH_LIMIT);
}

function BrandSwatchTile({ brand }: { brand: ResolvedBrand }) {
  const colors = brandSwatches(brand);

  if (colors.length === 0) {
    return <span aria-hidden="true" className={styles.tileEmpty} />;
  }

  return (
    <span aria-hidden="true" className={styles.tile}>
      {colors.map((color) => (
        <span key={color} style={{ background: color }} />
      ))}
    </span>
  );
}

function brandMeta(brand: ResolvedBrand): string {
  const font = brand.defaultFont?.family ?? brand.fonts[0]?.family;
  const colorCount = appendUniqueBrandColors(brand.brandColors, brand.chartExtensionColors).length;
  return [font ?? 'No font', colorCount > 0 ? `${colorCount} colors` : 'No colors'].join(' · ');
}

export function BrandPicker({
  className,
  customBrands,
  disabled,
  id,
  onChange,
  placeholder = 'Choose Brand',
  presets,
  value,
  variant = 'composer',
}: BrandPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BrandTab>('preset');
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const pool = value?.kind === 'custom' ? customBrands : presets;
  const active = value ? (pool.find((brand) => brand.id === value.id) ?? null) : null;
  const items = tab === 'preset' ? presets : customBrands;

  useEffect(() => {
    if (open && value) {
      setTab(value.kind === 'custom' ? 'custom' : 'preset');
    }
  }, [open, value]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const popover = popoverRef.current;
      if (!trigger || !popover) {
        return;
      }
      setPosition(
        computeAnchoredPopoverPosition({
          anchor: trigger.getBoundingClientRect(),
          popover: {
            height: popover.offsetHeight,
            width: popover.offsetWidth || POPOVER_WIDTH,
          },
          viewport: readViewportSize(),
        }),
      );
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, tab, items.length]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    globalThis.document.addEventListener('mousedown', handlePointerDown);
    globalThis.document.addEventListener('keydown', handleKeyDown);
    return () => {
      globalThis.document.removeEventListener('mousedown', handlePointerDown);
      globalThis.document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const triggerClass = [
    variant === 'panel' ? styles.panelTrigger : styles.composerTrigger,
    open ? styles.triggerOpen : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={variant === 'panel' ? styles.panelRoot : styles.composerRoot}>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Brand"
        className={triggerClass}
        disabled={disabled}
        id={id}
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        type="button"
      >
        {active ? (
          <BrandSwatchTile brand={active} />
        ) : (
          <Palette className={styles.triggerIcon} size={16} />
        )}
        <span className={styles.triggerLabel}>{active?.name ?? placeholder}</span>
        <ChevronDown className={styles.triggerChevron} size={14} />
      </button>

      {open
        ? createPortal(
            <div
              aria-label="Brand"
              className={styles.popover}
              ref={popoverRef}
              role="dialog"
              style={{ left: position.left, top: position.top }}
            >
              <div className={styles.tabs} role="tablist">
                <button
                  aria-selected={tab === 'preset'}
                  className={tab === 'preset' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                  onClick={() => setTab('preset')}
                  role="tab"
                  type="button"
                >
                  Presets
                </button>
                <button
                  aria-selected={tab === 'custom'}
                  className={tab === 'custom' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                  onClick={() => setTab('custom')}
                  role="tab"
                  type="button"
                >
                  My brands
                </button>
              </div>

              <div className={styles.list} role="listbox">
                {items.map((brand) => {
                  const isActive = value?.id === brand.id && value.kind === brand.kind;
                  return (
                    <button
                      aria-selected={isActive}
                      className={isActive ? `${styles.item} ${styles.itemActive}` : styles.item}
                      key={brand.id}
                      onClick={() => {
                        onChange(
                          isActive ? null : { id: brand.id, kind: brand.kind },
                        );
                        setOpen(false);
                      }}
                      role="option"
                      type="button"
                    >
                      <BrandSwatchTile brand={brand} />
                      <span className={styles.itemText}>
                        <span
                          className={styles.itemName}
                          style={{ fontFamily: brand.defaultFont?.value ?? undefined }}
                        >
                          {brand.name}
                        </span>
                        <span className={styles.itemMeta}>{brandMeta(brand)}</span>
                      </span>
                      {isActive ? <Check className={styles.itemCheck} size={15} /> : null}
                    </button>
                  );
                })}

                {items.length === 0 ? (
                  <p className={styles.empty}>
                    No brands yet. Create one to save your fonts and colors.
                  </p>
                ) : null}
              </div>
            </div>,
            globalThis.document.body,
          )
        : null}
    </div>
  );
}
