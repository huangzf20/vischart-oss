/** Author: Mike */

import { useEffect, useState } from 'react';
import { fetchStyledCanvasIconMarkup } from '../../lib/canvasIconSvg';
import styles from './CanvasIconView.module.css';

type CanvasIconViewProps = {
  color?: string;
  colorMap?: Record<string, string>;
  fit: 'contain' | 'cover';
  opacity?: number;
  src: string;
};

export function CanvasIconView({
  color,
  colorMap,
  fit,
  opacity = 1,
  src,
}: CanvasIconViewProps) {
  const [markup, setMarkup] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void fetchStyledCanvasIconMarkup(src, { color, colorMap }).then((nextMarkup) => {
      if (!cancelled) {
        setMarkup(nextMarkup);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [color, colorMap, src]);

  return (
    <div
      aria-hidden="true"
      className={fit === 'cover' ? `${styles.root} ${styles.cover}` : styles.root}
      dangerouslySetInnerHTML={markup ? { __html: markup } : undefined}
      style={{ opacity }}
    />
  );
}
