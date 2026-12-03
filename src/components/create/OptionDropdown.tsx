import { ChevronDown } from 'lucide-react';
import { useRef } from 'react';
import { useOutsideClick } from '../../lib/useOutsideClick';
import styles from './ComposerControls.module.css';

type Option<T extends string | number> = {
  label: string;
  value: T;
};

type OptionDropdownProps<T extends string | number, TOption extends Option<T> = Option<T>> = {
  ariaLabel: string;
  getOptionAriaLabel?: (option: TOption) => string;
  icon: React.ComponentType<{ size?: number }>;
  isOpen: boolean;
  menuClassName?: string;
  onChange: (value: T) => void;
  onClose: () => void;
  onToggle: () => void;
  options: TOption[];
  placeholder?: string;
  renderOption?: (option: TOption) => React.ReactNode;
  value: T | null;
};

export function OptionDropdown<T extends string | number, TOption extends Option<T> = Option<T>>({
  ariaLabel,
  getOptionAriaLabel,
  icon: Icon,
  isOpen,
  menuClassName,
  onChange,
  onClose,
  onToggle,
  options,
  placeholder,
  renderOption,
  value,
}: OptionDropdownProps<T, TOption>) {
  const containerRef = useRef<HTMLDivElement>(null);
  useOutsideClick(containerRef, isOpen, onClose);
  const current =
    value == null ? null : (options.find((option) => option.value === value) ?? null);
  const triggerLabel = current?.label ?? placeholder ?? options[0]?.label;

  return (
    <div className={styles.control} ref={containerRef}>
      <button
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={isOpen ? `${styles.trigger} ${styles.triggerOpen}` : styles.trigger}
        onClick={onToggle}
        type="button"
      >
        <Icon size={16} />
        <span>{triggerLabel}</span>
        <ChevronDown size={14} />
      </button>
      {isOpen ? (
        <ul
          aria-label={ariaLabel}
          className={menuClassName ? `${styles.menu} ${menuClassName}` : styles.menu}
          role="listbox"
        >
          {options.map((option) => (
            <li key={option.value}>
              <button
                aria-label={getOptionAriaLabel?.(option)}
                aria-selected={option.value === value}
                className={option.value === value ? styles.optionActive : undefined}
                onClick={() => {
                  onChange(option.value);
                  onClose();
                }}
                role="option"
                type="button"
              >
                {renderOption ? renderOption(option) : option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
