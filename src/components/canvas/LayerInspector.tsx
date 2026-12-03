import { getActiveCanvasElements, isCanvasElementSelected, type CanvasDocument } from '../../lib/canvasModel';
import styles from './Inspector.module.css';

type LayerInspectorProps = {
  document: CanvasDocument;
  onMove: (elementId: string, direction: 'forward' | 'backward') => void;
  onSelect: (elementId: string) => void;
};

const layerTypeLabels = {
  chart: 'Chart',
  image: 'Image',
  shape: 'Shape',
  text: 'Text',
} as const;

export function LayerInspector({ document, onMove, onSelect }: LayerInspectorProps) {
  const elements = getActiveCanvasElements(document);

  return (
    <div className={styles.layerList}>
      {[...elements].reverse().map((element) => (
        <div
          className={
            isCanvasElementSelected(document, element.id)
              ? `${styles.layerRow} ${styles.layerRowActive}`
              : styles.layerRow
          }
          key={element.id}
        >
          <button onClick={() => onSelect(element.id)}>
            {layerTypeLabels[element.type]}
            <small>{element.name}</small>
          </button>
          <span>
            <button
              aria-label={`Move ${element.name} backward`}
              onClick={() => onMove(element.id, 'backward')}
            >
              ↓
            </button>
            <button
              aria-label={`Move ${element.name} forward`}
              onClick={() => onMove(element.id, 'forward')}
            >
              ↑
            </button>
          </span>
        </div>
      ))}
    </div>
  );
}
