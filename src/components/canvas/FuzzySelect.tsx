/**
 * Compact searchable select for inspector fields (e.g. country).
 * Author: Mike
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { fuzzyMatch } from '../../lib/mapScope';
import styles from './FuzzySelect.module.css';

export type FuzzySelectOption = {
  label: string;
  value: string;
};

type FuzzySelectProps = {
  disabled?: boolean;
  emptyLabel?: string;
  label: string;
  onChange: (value: string) => void;
  options: FuzzySelectOption[];
  placeholder?: string;
  value: string;
};

export function FuzzySelect({
  disabled = false,
  emptyLabel = 'No matches',
  label,
  onChange,
  options,
  placeholder = 'Search…',
  value,
}: FuzzySelectProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((option) => option.value === value) ?? null;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(selected?.label ?? '');

  useEffect(() => {
    if (!open) {
      setQuery(selected?.label ?? '');
    }
  }, [open, selected?.label, value]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const filtered = useMemo(() => {
    return options.filter((option) => fuzzyMatch(query, option.label, option.value));
  }, [options, query]);

  return (
    <label className={styles.field}>
      <span>{label}</span>
      <div className={styles.root} ref={rootRef}>
        <input
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={open}
          disabled={disabled}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          placeholder={placeholder}
          role="combobox"
          type="text"
          value={query}
        />
        {open && !disabled ? (
          <div className={styles.menu} id={listId} role="listbox">
            {filtered.length === 0 ? (
              <p className={styles.meta}>{emptyLabel}</p>
            ) : (
              filtered.map((option) => (
                <button
                  className={styles.option}
                  key={option.value}
                  onClick={() => {
                    onChange(option.value);
                    setQuery(option.label);
                    setOpen(false);
                  }}
                  role="option"
                  type="button"
                >
                  {option.label}
                </button>
              ))
            )}
          </div>
        ) : null}
      </div>
    </label>
  );
}
