import { describe, expect, it } from 'vitest';
import {
  createDefaultCanvasDocument,
  selectCanvasElements,
  toggleCanvasElementSelection,
} from './canvasModel';

describe('toggleCanvasElementSelection', () => {
  const doc = createDefaultCanvasDocument();

  it('adds an unselected element to the selection', () => {
    const next = toggleCanvasElementSelection(doc, 'a');
    expect(next.selectedElementIds).toEqual(['a']);
  });

  it('appends so the toggled-on element becomes primary', () => {
    const selected = selectCanvasElements(doc, ['a']);
    const next = toggleCanvasElementSelection(selected, 'b');
    expect(next.selectedElementIds).toEqual(['a', 'b']);
  });

  it('removes an already-selected element', () => {
    const selected = selectCanvasElements(doc, ['a', 'b', 'c']);
    const next = toggleCanvasElementSelection(selected, 'b');
    expect(next.selectedElementIds).toEqual(['a', 'c']);
  });
});
