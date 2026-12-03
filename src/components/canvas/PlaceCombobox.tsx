/**
 * Searchable place / region combobox for map chart data editing.
 * Author: Mike
 */
import { useEffect, useId, useRef, useState } from 'react';
import { searchPlaces, type GeocodePlace } from '../../lib/geocodeClient';
import { echartsMapName, resolveMapScope, type MapScope } from '../../lib/mapScope';
import { ensureMapRegistered, listRegionNames } from '../../lib/geoMaps';
import styles from './PlaceCombobox.module.css';

type PlaceComboboxProps = {
  value: string;
  mapScope?: MapScope | null;
  onChange: (value: string) => void;
  onBlur?: () => void;
  className?: string;
};

type Option = {
  id: string;
  label: string;
  group: 'Regions' | 'Places';
};

export function PlaceCombobox({
  value,
  mapScope,
  onChange,
  onBlur,
  className,
}: PlaceComboboxProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [places, setPlaces] = useState<GeocodePlace[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const scope = resolveMapScope(mapScope);
  const [regions, setRegions] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const resolved = resolveMapScope(mapScope);
    const name = echartsMapName(resolved);
    void ensureMapRegistered(resolved).then(() => {
      if (!cancelled) {
        setRegions(listRegionNames(name));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mapScope?.countryCode, mapScope?.level]);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setPlaces([]);
      setSearchError(null);
      return undefined;
    }

    let cancelled = false;
    const country = scope.level === 'world' ? undefined : scope.countryCode;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void searchPlaces(trimmed, {
        country,
      })
        .then((results) => {
          if (!cancelled) {
            setPlaces(results);
            setSearchError(null);
          }
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setPlaces([]);
            setSearchError(error instanceof Error ? error.message : 'Search failed');
          }
        })
        .finally(() => {
          if (!cancelled) {
            setSearching(false);
          }
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, scope.countryCode, scope.level]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        onBlur?.();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open, onBlur]);

  const regionOptions: Option[] = regions
    .filter((name) => {
      const q = query.trim().toLowerCase();
      return !q || name.toLowerCase().includes(q);
    })
    .slice(0, 40)
    .map((name) => ({ id: `region:${name}`, label: name, group: 'Regions' as const }));

  const placeOptions: Option[] = places.map((place) => ({
    id: place.id,
    label: place.name,
    group: 'Places' as const,
  }));

  const options = [...regionOptions, ...placeOptions];

  const pick = (label: string) => {
    onChange(label);
    setQuery(label);
    setOpen(false);
  };

  return (
    <div className={`${styles.root} ${className ?? ''}`} ref={rootRef}>
      <input
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={open}
        className={styles.input}
        onChange={(event) => {
          setQuery(event.target.value);
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={(event) => {
          setOpen(true);
          event.currentTarget.select();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder="Search places…"
        role="combobox"
        type="text"
        value={query}
      />
      {open ? (
        <div className={styles.menu} id={listId} role="listbox">
          {searching ? <div className={styles.meta}>Searching…</div> : null}
          {searchError ? <div className={styles.error}>{searchError}</div> : null}
          {options.length === 0 && !searching ? (
            <div className={styles.meta}>Type to search regions or places</div>
          ) : null}
          {(['Regions', 'Places'] as const).map((group) => {
            const groupOptions = options.filter((option) => option.group === group);
            if (groupOptions.length === 0) {
              return null;
            }
            return (
              <div key={group}>
                <div className={styles.group}>{group}</div>
                {groupOptions.map((option) => (
                  <button
                    className={styles.option}
                    key={option.id}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      pick(option.label);
                    }}
                    role="option"
                    type="button"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
