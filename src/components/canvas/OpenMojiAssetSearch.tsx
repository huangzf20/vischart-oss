import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getOpenMojiInsertPayload,
  getOpenMojiSrc,
  searchOpenMoji,
  type OpenMojiIcon,
} from '../../lib/openmojiIcons';
import styles from './IconAssetSearch.module.css';

type OpenMojiAssetSearchProps = {
  layout?: 'compact' | 'wide';
  onInsertImage: (payload: {
    alt: string;
    src: string;
    width?: number;
    height?: number;
    fit?: 'contain' | 'cover';
  }) => void;
};

export function OpenMojiAssetSearch({ layout = 'compact', onInsertImage }: OpenMojiAssetSearchProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [icons, setIcons] = useState<OpenMojiIcon[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 200);

    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    void searchOpenMoji(debouncedQuery).then((results) => {
      if (cancelled) {
        return;
      }
      setIcons(results);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  return (
    <div className={layout === 'wide' ? `${styles.root} ${styles.rootWide}` : styles.root}>
      <input
        aria-label="Search emoji"
        className={styles.searchInput}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search OpenMoji"
        type="search"
        value={query}
      />
      <p className={styles.credit}>
        All emojis designed by{' '}
        <a href="https://openmoji.org/" rel="noreferrer" target="_blank">
          OpenMoji
        </a>{' '}
        – the open-source emoji and icon project. License:{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer" target="_blank">
          CC BY-SA 4.0
        </a>
      </p>

      {isLoading ? (
        <p className={styles.status}>Loading emoji…</p>
      ) : icons.length === 0 ? (
        <p className={styles.status}>
          <Search aria-hidden="true" size={14} /> No emoji found
        </p>
      ) : (
        <div className={layout === 'wide' ? styles.scrollArea : undefined}>
          <div className={layout === 'wide' ? `${styles.grid} ${styles.gridWide}` : styles.grid}>
            {icons.map((icon) => (
              <button
                className={styles.card}
                key={icon.hexcode}
                onClick={() => onInsertImage(getOpenMojiInsertPayload(icon))}
                title={icon.annotation}
                type="button"
              >
                <span className={styles.preview}>
                  <img alt="" loading="lazy" src={getOpenMojiSrc(icon.hexcode)} />
                </span>
                <span className={styles.label}>{icon.annotation}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
