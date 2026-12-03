import { describe, expect, it } from 'vitest';
import {
  CANVAS_AUTOSAVE_DELAY_MS,
  formatCanvasSaveLabel,
  isCanvasSaveHotkey,
  type CanvasSaveStatus,
} from './canvasSave';

describe('canvasSave', () => {
  it('exposes a 3s idle autosave delay', () => {
    expect(CANVAS_AUTOSAVE_DELAY_MS).toBe(3000);
  });

  it('formats status labels for the canvas topbar', () => {
    const cases: Array<[CanvasSaveStatus, string]> = [
      ['saved', 'Saved'],
      ['unsaved', 'Unsaved'],
      ['saving', 'Saving…'],
      ['error', 'Save failed'],
    ];

    for (const [status, label] of cases) {
      expect(formatCanvasSaveLabel(status)).toBe(label);
    }
  });

  it('detects Ctrl/Cmd+S save hotkeys and ignores other chords', () => {
    expect(
      isCanvasSaveHotkey({ key: 's', metaKey: true, ctrlKey: false, altKey: false }),
    ).toBe(true);
    expect(
      isCanvasSaveHotkey({ key: 'S', metaKey: false, ctrlKey: true, altKey: false }),
    ).toBe(true);
    expect(
      isCanvasSaveHotkey({ key: 's', metaKey: false, ctrlKey: false, altKey: false }),
    ).toBe(false);
    expect(
      isCanvasSaveHotkey({ key: 's', metaKey: true, ctrlKey: false, altKey: true }),
    ).toBe(false);
  });
});
