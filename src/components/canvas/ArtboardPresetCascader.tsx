import { ChevronDown, ChevronRight, File } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ARTBOARD_PRESET_GROUPS,
  findMatchingPresetInGroups,
  type ArtboardPreset,
  type ArtboardPresetGroup,
} from '../../lib/artboardPresets';
import type { DisplayDpi } from '../../lib/displayUnits';
import styles from './ArtboardPresetCascader.module.css';

const ASPECT_THUMB_MAX = 22;

function aspectThumbSize(width: number, height: number) {
  const ratio = width / Math.max(height, 1);
  if (ratio >= 1) {
    return {
      width: ASPECT_THUMB_MAX,
      height: Math.max(8, Math.round(ASPECT_THUMB_MAX / ratio)),
    };
  }
  return {
    width: Math.max(8, Math.round(ASPECT_THUMB_MAX * ratio)),
    height: ASPECT_THUMB_MAX,
  };
}

export function parseCustomPx(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  const next = Number(trimmed);
  if (!Number.isFinite(next) || next <= 0) {
    return null;
  }
  return Math.round(next);
}

type ArtboardPresetCascaderProps = {
  artboardSize: { height: number; width: number } | null;
  dpi: DisplayDpi;
  groups?: ArtboardPresetGroup[];
  onSelect: (preset: ArtboardPreset) => void;
  placeholder?: string;
  /** inspector: labeled full-width control; composer: compact chip like other Compose options */
  variant?: 'composer' | 'inspector';
};

const PANEL_WIDTH = 380;
const VIEWPORT_MARGIN = 12;
const MIN_TOP = 48;

function getViewportSize() {
  return {
    width: window.visualViewport?.width ?? document.documentElement.clientWidth,
    height: window.visualViewport?.height ?? document.documentElement.clientHeight,
  };
}

/**
 * inspector: align to trigger right (open left).
 * composer: align to trigger left (open right), flip if needed.
 */
function computePanelPosition(
  triggerRect: DOMRect,
  panelSize: { width: number; height: number },
  align: 'start' | 'end',
) {
  const { width: panelWidth, height: panelHeight } = panelSize;
  const { width: viewportWidth, height: viewportHeight } = getViewportSize();

  let left = align === 'end' ? triggerRect.right - panelWidth : triggerRect.left;
  if (left < VIEWPORT_MARGIN) {
    left = triggerRect.left;
  }
  if (left + panelWidth > viewportWidth - VIEWPORT_MARGIN) {
    left = triggerRect.right - panelWidth;
  }
  if (left + panelWidth > viewportWidth - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, viewportWidth - panelWidth - VIEWPORT_MARGIN);
  }
  left = Math.max(VIEWPORT_MARGIN, left);

  let top = triggerRect.bottom + 6;
  if (top + panelHeight > viewportHeight - VIEWPORT_MARGIN) {
    top = Math.max(MIN_TOP, triggerRect.top - panelHeight - 6);
  }
  top = Math.max(MIN_TOP, top);

  return { top, left };
}

export function ArtboardPresetCascader({
  artboardSize,
  dpi,
  groups = ARTBOARD_PRESET_GROUPS,
  onSelect,
  placeholder,
  variant = 'inspector',
}: ArtboardPresetCascaderProps) {
  const isComposer = variant === 'composer';
  // Composer empty state uses "Layout"; canvas inspector unmatched size stays "Custom".
  const emptyLabel = placeholder ?? (isComposer ? 'Layout' : 'Custom');
  const [open, setOpen] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(
    groups[0]?.id ?? null,
  );
  const [panelPosition, setPanelPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const matched = artboardSize ? findMatchingPresetInGroups(artboardSize, dpi, groups) : null;
  const triggerLabel = matched?.label ?? emptyLabel;
  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? groups[0];

  useEffect(() => {
    if (!open) {
      return;
    }
    if (matched?.group) {
      setActiveGroupId(matched.group);
    }
  }, [open, matched?.group]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !panelRef.current) {
      return;
    }

    const updatePosition = () => {
      if (!triggerRef.current || !panelRef.current) {
        return;
      }
      setPanelPosition(
        computePanelPosition(
          triggerRef.current.getBoundingClientRect(),
          {
            width: panelRef.current.offsetWidth || PANEL_WIDTH,
            height: panelRef.current.offsetHeight,
          },
          isComposer ? 'start' : 'end',
        ),
      );
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [open, activeGroupId, isComposer]);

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

  return (
    <div className={isComposer ? styles.composerRoot : styles.root}>
      {isComposer ? null : <span className={styles.label}>Preset</span>}
      <button
        aria-expanded={open}
        aria-label={isComposer ? 'Layout' : undefined}
        className={
          isComposer
            ? open
              ? `${styles.composerTrigger} ${styles.composerTriggerOpen}`
              : styles.composerTrigger
            : styles.trigger
        }
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        type="button"
      >
        {isComposer ? <File size={16} /> : null}
        <span>{triggerLabel}</span>
        {isComposer ? (
          <ChevronDown size={14} />
        ) : (
          <ChevronRight className={open ? styles.chevronOpen : styles.chevron} size={14} />
        )}
      </button>
      {open
        ? createPortal(
            <div
              className={styles.panel}
              ref={panelRef}
              role="listbox"
              style={{ top: panelPosition.top, left: panelPosition.left }}
            >
              <div className={styles.groups}>
                {groups.map((group) => (
                  <button
                    className={`${styles.groupItem}${
                      group.id === activeGroup?.id ? ` ${styles.groupItemActive}` : ''
                    }`}
                    key={group.id}
                    onMouseEnter={() => setActiveGroupId(group.id)}
                    onClick={() => setActiveGroupId(group.id)}
                    type="button"
                  >
                    <span>{group.label}</span>
                    <ChevronRight size={14} />
                  </button>
                ))}
              </div>
              <div className={styles.presets}>
                {activeGroup?.presets.map((preset) => {
                  const isActive = matched?.id === preset.id;
                  const thumb = aspectThumbSize(preset.width, preset.height);
                  return (
                    <button
                      className={`${styles.presetItem}${isActive ? ` ${styles.presetItemActive}` : ''}`}
                      key={preset.id}
                      onClick={() => {
                        onSelect(preset);
                        setOpen(false);
                      }}
                      type="button"
                    >
                      <span className={styles.presetText}>
                        <span className={styles.presetLabel}>{preset.label}</span>
                        <span className={styles.presetSize}>
                          {preset.kind === 'px'
                            ? `${preset.width} × ${preset.height} px`
                            : `${preset.width} × ${preset.height} ${preset.unit}`}
                        </span>
                      </span>
                      <span aria-hidden="true" className={styles.aspectThumb}>
                        <span
                          className={styles.aspectShape}
                          style={{ width: thumb.width, height: thumb.height }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
