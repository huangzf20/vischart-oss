import type { CSSProperties } from 'react';
import {
  RESIZE_HANDLES,
  resizeHandleCursor,
  type ResizeHandle,
} from '../../lib/resizeFrame';
import styles from './ResizeHandles.module.css';

type ResizeHandlesProps = {
  /** Canvas zoom scale (1 = 100%). Handles stay constant on screen via inverse scale. */
  zoomScale?: number;
  onPointerDown: (
    event: React.PointerEvent<HTMLElement>,
    handle: ResizeHandle,
  ) => void;
  onRotatePointerDown?: (event: React.PointerEvent<HTMLElement>) => void;
  showRotateHandle?: boolean;
};

export function ResizeHandles({
  zoomScale = 1,
  onPointerDown,
  onRotatePointerDown,
  showRotateHandle = false,
}: ResizeHandlesProps) {
  const handleScale = 1 / Math.max(zoomScale, 0.01);
  const rootStyle = {
    '--handle-scale': String(handleScale),
  } as CSSProperties;

  return (
    <div className={styles.root} style={rootStyle}>
      {showRotateHandle && onRotatePointerDown ? (
        <>
          <span aria-hidden="true" className={styles.rotateConnector} />
          <span
            aria-hidden="true"
            aria-label="Rotate"
            className={styles.rotateHandle}
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => {
              event.stopPropagation();
              onRotatePointerDown(event);
            }}
          />
        </>
      ) : null}
      {RESIZE_HANDLES.map((handle) => (
        <span
          key={handle}
          aria-hidden="true"
          className={`${styles.handle} ${styles[handle]}`}
          style={{ cursor: resizeHandleCursor(handle) }}
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => {
            event.stopPropagation();
            onPointerDown(event, handle);
          }}
        />
      ))}
    </div>
  );
}
