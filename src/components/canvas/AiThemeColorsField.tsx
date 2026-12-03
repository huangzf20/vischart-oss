import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  AI_THEME_COLOR_MAX,
  defaultAiThemeColorSeed,
} from '../../lib/aiThemeColors';
import { isValidHex, normalizeHex } from '../../lib/colorUtils';
import { ColorPickerPopover } from './ColorPickerPopover';
import styles from './AiThemeColorsField.module.css';

type AiThemeColorsFieldProps = {
  colors: string[];
  disabled?: boolean;
  onChange: (colors: string[]) => void;
};

function sameHex(a: string, b: string): boolean {
  return normalizeHex(a) === normalizeHex(b);
}

/** Compact 1–3 theme color chips for AI Generation / SVG panels. Author: Mike */
export function AiThemeColorsField({
  colors,
  disabled = false,
  onChange,
}: AiThemeColorsFieldProps) {
  const seed = defaultAiThemeColorSeed();
  const [addOpen, setAddOpen] = useState(false);
  const [pickedColor, setPickedColor] = useState(seed);
  const pickedColorRef = useRef(seed);
  const hasUncommittedColorRef = useRef(false);

  function updateAt(index: number, next: string) {
    if (!isValidHex(next)) {
      return;
    }
    const normalized = normalizeHex(next).toUpperCase();
    onChange(colors.map((color, i) => (i === index ? normalized : color)));
  }

  function removeAt(index: number) {
    onChange(colors.filter((_, i) => i !== index));
  }

  function addColor(color: string) {
    if (colors.length >= AI_THEME_COLOR_MAX || !isValidHex(color)) {
      return;
    }
    const normalized = normalizeHex(color).toUpperCase();
    if (colors.some((existing) => sameHex(existing, normalized))) {
      return;
    }
    onChange([...colors, normalized]);
  }

  return (
    <div className={styles.row}>
      {colors.map((color, index) => (
        <span className={styles.chipWrap} key={index}>
          <ColorPickerPopover
            allowGradient={false}
            compact
            disabled={disabled}
            label={`Theme color ${index + 1}`}
            onChange={(next) => updateAt(index, next)}
            triggerClassName={styles.chip}
            value={color}
          />
          <button
            aria-label={`Remove ${color}`}
            className={styles.remove}
            disabled={disabled}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              removeAt(index);
            }}
            type="button"
          >
            <X size={9} />
          </button>
        </span>
      ))}
      {colors.length < AI_THEME_COLOR_MAX ? (
        <ColorPickerPopover
          allowGradient={false}
          compact
          disabled={disabled}
          label="Add theme color"
          onChange={(next) => {
            pickedColorRef.current = next;
            hasUncommittedColorRef.current = true;
            setPickedColor(next);
          }}
          onCommit={(color) => {
            hasUncommittedColorRef.current = false;
            addColor(color);
          }}
          onOpenChange={(next) => {
            setAddOpen(next);
            if (!next && hasUncommittedColorRef.current) {
              hasUncommittedColorRef.current = false;
              addColor(pickedColorRef.current);
            }
            if (next) {
              const nextSeed = colors[colors.length - 1] ?? seed;
              pickedColorRef.current = nextSeed;
              setPickedColor(nextSeed);
            }
          }}
          open={addOpen}
          placeholder
          placeholderIcon="plus"
          triggerClassName={styles.addChip}
          value={pickedColor}
        />
      ) : null}
    </div>
  );
}
